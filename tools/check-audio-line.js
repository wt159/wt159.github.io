#!/usr/bin/env node
/**
 * 音频线一致性校验。
 *
 * 运行前置：**先构建、再校验**。
 *   bundle exec jekyll build
 *   node tools/check-audio-line.js
 * 校验项 6 读的是构建产物 `_site/audio.html`；没构建时脚本会直接说明
 * “请先构建”并退出 2，不会把缺产物误报成数据错误。
 *
 * 只读：本脚本扫描数据文件、文章源文件、演示文件与构建产物，不写任何文件。
 * 零依赖：只用 Node 标准库，不需要 YAML 解析器或测试框架。
 *
 * 校验项（编号即执行顺序）：
 *   [1] 数据文件 `_data/audio_line.json` 能被解析
 *   [2] 每个条目的源文件在磁盘上存在
 *   [3] 条目无重复（同一路径跨组也不得出现两次）
 *   [4] 数据文件覆盖的文章集合 == 标题或 `tags:` 命中 `keywords` 的文章集合
 *       （同时防遗漏与防多收）。关键词只从数据文件读，脚本内不含关键词字面量。
 *   [5] `demos` 里每个地址指向的文件存在
 *   [6] 构建产物分组容器内的条目链接数 == 条目数，且每条链接都能落到 _site 下的文件
 *   [7] 演示文件里不含 Liquid 字面量 `{{` 与 `{%`
 *
 * 退出码：
 *   0  全部通过
 *   1  有一项或多项校验失败（输出中指名失败条目/分组/路径）
 *   2  前置条件不满足或用法错误（未构建、找不到数据文件、未知参数）
 */
var fs = require('fs');
var path = require('path');

// 以脚本自身位置定位仓库根，避免依赖调用时的 cwd。
var ROOT = path.resolve(__dirname, '..');

var DATA_FILE = '_data/audio_line.json';
var POSTS_DIR = '_posts';
var BUILT_DIR = '_site';
var BUILT_PAGE = BUILT_DIR + '/audio.html';

var EXIT_OK = 0;
var EXIT_FAILED = 1;
var EXIT_PREREQ = 2;

var USAGE = [
  '音频线一致性校验',
  '',
  '用法：',
  '  bundle exec jekyll build          # 运行前置：先构建',
  '  node tools/check-audio-line.js    # 再校验，通过则退出 0',
  '',
  '选项：',
  '  -h, --help   打印本说明',
  '',
  '退出码：0 通过 / 1 校验失败 / 2 前置条件不满足或用法错误'
].join('\n');

function abs(relPath) {
  return path.join(ROOT, relPath);
}

function exists(relPath) {
  try {
    fs.statSync(abs(relPath));
    return true;
  } catch {
    return false;
  }
}

// 数据文件里的站点绝对地址（/assets/labs/sampling.html）对应仓库里的站点根路径。
function siteRelative(url) {
  return String(url === undefined ? '' : url).replace(/^\/+/, '');
}

function frontMatter(source) {
  var m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  return m ? m[1] : null;
}

function frontMatterField(block, name) {
  var m = new RegExp('^' + name + ':[ \\t]*(.*)$', 'm').exec(block);
  return m ? m[1].trim() : '';
}

function postFiles() {
  return fs.readdirSync(abs(POSTS_DIR)).filter(function (name) {
    return /\.md$/i.test(name);
  }).sort();
}

function result(problems, note, context) {
  return { problems: problems, note: note, context: context };
}

// ---- 校验 1：数据文件能被解析 ---------------------------------------------
// 这一项是其余六项的前提，单独跑：解析失败时 2-7 无从下手。
function loadData() {
  var data;
  try {
    data = JSON.parse(fs.readFileSync(abs(DATA_FILE), 'utf8'));
  } catch (err) {
    return result([DATA_FILE + ' 解析失败：' + err.message]);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return result([DATA_FILE + ' 顶层不是 JSON 对象']);
  }
  var problems = [];
  if (!Array.isArray(data.groups)) problems.push(DATA_FILE + ' 缺少 groups 数组');
  if (!Array.isArray(data.keywords)) problems.push(DATA_FILE + ' 缺少 keywords 数组');
  if (!Array.isArray(data.demos)) problems.push(DATA_FILE + ' 缺少 demos 数组');
  if (problems.length > 0) return result(problems);

  var groups = data.groups.map(function (group) {
    return {
      name: String(group.name),
      items: Array.isArray(group.items) ? group.items.map(function (item) {
        return String(item.path);
      }) : []
    };
  });
  var allPaths = [];
  groups.forEach(function (group) {
    group.items.forEach(function (itemPath) {
      allPaths.push(itemPath);
    });
  });
  var keywords = data.keywords.map(function (keyword) {
    return String(keyword);
  }).filter(function (keyword) {
    return keyword.trim() !== '';
  });

  return result([], groups.length + ' 组 / ' + allPaths.length + ' 条目 / ' +
    keywords.length + ' 关键词 / ' + data.demos.length + ' 演示', {
    groups: groups,
    allPaths: allPaths,
    keywords: keywords,
    demos: data.demos
  });
}

// ---- 校验 2：每个条目的源文件在磁盘上存在 ---------------------------------
// 分组 → 条目的两层遍历在多项校验里重复，这里收成一处；条目称谓也只有一个
// 拼装点，报告里的“分组「X」第 N 条”不会各处写得不一样。
function eachEntry(ctx, visit) {
  ctx.groups.forEach(function (group) {
    group.items.forEach(function (itemPath, index) {
      visit(itemPath, entryLabel(group, index));
    });
  });
}

function entryLabel(group, index) {
  return '分组「' + group.name + '」第 ' + (index + 1) + ' 条';
}

function checkEntryFiles(ctx) {
  var problems = [];
  eachEntry(ctx, function (itemPath, label) {
    if (!exists(itemPath)) {
      problems.push(label + '：' + itemPath + ' 在磁盘上不存在');
    }
  });
  return result(problems, ctx.allPaths.length + '/' + ctx.allPaths.length);
}

// ---- 校验 3：条目无重复（跨组也不行） -------------------------------------
function checkDuplicates(ctx) {
  var occurrences = {};
  eachEntry(ctx, function (itemPath, label) {
    if (!occurrences[itemPath]) occurrences[itemPath] = [];
    occurrences[itemPath].push(label);
  });
  var problems = [];
  Object.keys(occurrences).forEach(function (itemPath) {
    if (occurrences[itemPath].length > 1) {
      problems.push('重复：' + itemPath + ' 出现在 ' + occurrences[itemPath].join('、'));
    }
  });
  return result(problems, ctx.allPaths.length + ' 条目互不相同');
}

// ---- 校验 4：覆盖集合 == 命中关键词的文章集合 -----------------------------
// “文章集合”的定义：_posts 下**带 front matter 块**的 .md 文件。
// Jekyll 只发布有 front matter 的文件；_posts/chatgpt-promat.md 没有任何
// front matter（首行是空行，直接是表格），因此它从来不是文章，既不进
// “命中关键词”的集合，也不该出现在数据文件里。用“必须有 front matter”
// 定义集合，这条差异天然成立，不需要维护文件名黑名单。
function matchedArticles(keywords) {
  var matched = {};
  postFiles().forEach(function (name) {
    var itemPath = POSTS_DIR + '/' + name;
    var block = frontMatter(fs.readFileSync(abs(itemPath), 'utf8'));
    if (block === null) return;
    var haystack = (frontMatterField(block, 'title') + ' ' + frontMatterField(block, 'tags')).toLowerCase();
    var hits = keywords.filter(function (keyword) {
      return haystack.indexOf(keyword.toLowerCase()) !== -1;
    });
    if (hits.length > 0) matched[itemPath] = hits;
  });
  return matched;
}

function checkArticleCoverage(ctx) {
  var matched = matchedArticles(ctx.keywords);
  var registered = {};
  ctx.allPaths.forEach(function (itemPath) {
    registered[itemPath] = true;
  });

  var problems = [];
  Object.keys(matched).forEach(function (itemPath) {
    if (!registered[itemPath]) {
      problems.push('遗漏：' + itemPath + ' 命中关键词「' + matched[itemPath].join('」「') + '」，但数据文件没有登记');
    }
  });
  Object.keys(registered).forEach(function (itemPath) {
    if (!matched[itemPath]) {
      problems.push('多收：数据文件登记了 ' + itemPath + '，但它的标题与 tags: 都不命中任何关键词');
    }
  });

  return result(problems, '命中关键词的文章 ' + Object.keys(matched).length + ' 篇，数据文件登记 ' +
    ctx.allPaths.length + ' 条，两个集合相同');
}

// ---- 校验 5：演示地址指向的文件存在 ---------------------------------------
function checkDemos(ctx) {
  var problems = [];
  ctx.demos.forEach(function (demo, index) {
    var file = siteRelative(demo.url);
    if (file === '') {
      problems.push('演示第 ' + (index + 1) + ' 项「' + demo.title + '」没有 url');
    } else if (!exists(file)) {
      problems.push('演示「' + demo.title + '」的地址 ' + demo.url + ' 指向的文件 ' + file + ' 不存在');
    }
  });
  return result(problems, ctx.demos.length + '/' + ctx.demos.length);
}

// ---- 校验 6：构建产物分组容器内的条目链接数 == 条目数 ---------------------
// 只数分组容器内的条目，不数整页 <a>——页面上还有演示入口
// （<section class="audio-line__demos" data-audio-demos>，位于所有分组之外）。
function builtGroups() {
  var html = fs.readFileSync(abs(BUILT_PAGE), 'utf8');
  var groups = [];
  var groupRe = /<section class="audio-line__group" data-audio-group="([^"]*)">/g;
  var groupMatch;
  while ((groupMatch = groupRe.exec(html)) !== null) {
    var sectionEnd = html.indexOf('</section>', groupRe.lastIndex);
    groups.push({
      name: groupMatch[1],
      body: html.slice(groupRe.lastIndex, sectionEnd === -1 ? html.length : sectionEnd)
    });
  }
  return groups;
}

function builtItems(group) {
  var items = [];
  var itemRe = /<li class="(audio-line__item[^"]*)" data-audio-path="([^"]*)">([\s\S]*?)<\/li>/g;
  var itemMatch;
  while ((itemMatch = itemRe.exec(group.body)) !== null) {
    items.push({ classes: itemMatch[1], itemPath: itemMatch[2], body: itemMatch[3] });
  }
  return items;
}

function checkBuiltPage(ctx) {
  var hrefRe = /href="(\/\d{4}\/\d{2}\/\d{2}\/[^"]+\.html)"/;
  var problems = [];
  var pageGroups = builtGroups();
  var itemTotal = 0;
  var linkTotal = 0;

  if (pageGroups.length !== ctx.groups.length) {
    problems.push('分组数不符：构建产物 ' + pageGroups.length + ' 个分组，数据文件 ' +
      ctx.groups.length + ' 个分组（构建产物：' +
      pageGroups.map(function (group) { return '「' + group.name + '」'; }).join('') + '）');
  }

  pageGroups.forEach(function (pageGroup, groupIndex) {
    var expected = ctx.groups[groupIndex];
    if (expected && expected.name !== pageGroup.name) {
      problems.push('第 ' + (groupIndex + 1) + ' 个分组名不符：构建产物是「' + pageGroup.name +
        '」，数据文件是「' + expected.name + '」');
    }

    var items = builtItems(pageGroup);
    itemTotal += items.length;

    items.forEach(function (item) {
      var href = hrefRe.exec(item.body);
      if (item.classes.indexOf('audio-line__item--missing') !== -1) {
        problems.push('分组「' + pageGroup.name + '」的条目 ' + item.itemPath +
          ' 未能解析成链接（渲染成 audio-line__item--missing），页面上的链接少一条');
        return;
      }
      if (!href) {
        problems.push('分组「' + pageGroup.name + '」的条目 ' + item.itemPath + ' 没有可解析的条目链接');
        return;
      }
      linkTotal += 1;
      // href 是站点绝对地址且经过百分号编码（/2022/08/07/%E9%9F%B3...html），
      // 解码后落到 _site/ 下才对得到磁盘上的构建产物。
      var decoded;
      try {
        decoded = decodeURIComponent(href[1]).replace(/^\/+/, '');
      } catch (err) {
        problems.push('分组「' + pageGroup.name + '」的条目 ' + item.itemPath + ' 链接 ' + href[1] +
          ' 不是合法的百分号编码：' + err.message);
        return;
      }
      var target = BUILT_DIR + '/' + decoded;
      if (!exists(target)) {
        problems.push('分组「' + pageGroup.name + '」的条目 ' + item.itemPath + ' 链接 ' + href[1] +
          ' 在构建产物里找不到对应文件（解码后 ' + target + '）');
      }
    });

    if (expected && items.length !== expected.items.length) {
      problems.push('分组「' + pageGroup.name + '」条目数不符：构建产物 ' + items.length +
        ' 条，数据文件 ' + expected.items.length + ' 条');
    }
  });

  if (itemTotal !== ctx.allPaths.length) {
    problems.push('分组容器内条目共 ' + itemTotal + ' 条，数据文件条目 ' + ctx.allPaths.length + ' 条');
  }

  return result(problems, pageGroups.length + ' 个分组 / ' + itemTotal + ' 个条目链接 / ' +
    linkTotal + ' 条可达 _site 下的页面');
}

// ---- 校验 7：演示文件里不含 Liquid 字面量 ---------------------------------
// 三个演示文件都没有 front matter，Jekyll 因此把它们当静态文件原样拷贝
// （实测：写进演示文件的 {{ 1 }} 会逐字出现在 _site 里，不会被渲染），
// 所以现在并没有“会被 Liquid 处理”的故障模式。这道闸是插入保护：一旦以后
// 给演示文件加上了 front matter，Jekyll 就会把它当页面渲染，届时 {{ 或 {%
// 会被 Liquid 处理，轻则输出错乱，重则构建失败。
function checkLiquidLiterals(ctx) {
  var problems = [];
  ctx.demos.forEach(function (demo) {
    var file = siteRelative(demo.url);
    if (file === '' || !exists(file)) return; // 文件缺失已由校验 5 报告
    var source = fs.readFileSync(abs(file), 'utf8');
    ['{{', '{%'].forEach(function (literal) {
      var at = source.indexOf(literal);
      if (at === -1) return;
      var line = source.slice(0, at).split('\n').length;
      problems.push(file + ' 第 ' + line + ' 行出现 Liquid 字面量 ' + literal + '，会被 Jekyll 渲染：' +
        source.slice(at, at + 40).split('\n')[0]);
    });
  });
  return result(problems, ctx.demos.length + ' 个演示文件干净');
}

var CHECKS = [
  { title: '条目源文件存在', run: checkEntryFiles },
  { title: '条目无重复', run: checkDuplicates },
  { title: '覆盖集合一致', run: checkArticleCoverage },
  { title: '演示文件存在', run: checkDemos },
  { title: '构建产物条目链接数', run: checkBuiltPage },
  { title: '演示文件无 Liquid 字面量', run: checkLiquidLiterals }
];

// 校验 1（数据文件可解析）是其余校验的前提、单独跑，所以列表下标 index 对应
// 编号 index + 2；编号和总数都从这一份列表推导，新增一项只改列表。
var CHECK_COUNT = CHECKS.length + 1;

function checkNumber(index) {
  return index + 2;
}

function report(num, title, problems, note) {
  if (problems.length > 0) {
    console.log('  [' + num + '/' + CHECK_COUNT + '] ' + title + ' … 失败');
    problems.forEach(function (problem) {
      console.log('        - ' + problem);
    });
    return false;
  }
  console.log('  [' + num + '/' + CHECK_COUNT + '] ' + title + ' … 通过' + (note ? '（' + note + '）' : ''));
  return true;
}

function main(argv) {
  var args = argv.slice(2);
  if (args.indexOf('-h') !== -1 || args.indexOf('--help') !== -1) {
    console.log(USAGE);
    return EXIT_OK;
  }
  if (args.length > 0) {
    console.log(USAGE);
    console.error('\n未知参数：' + args.join(' '));
    return EXIT_PREREQ;
  }

  console.log('音频线一致性校验（运行前置：先构建，再校验）\n');

  if (!exists(DATA_FILE)) {
    console.error('错误：找不到数据文件 ' + DATA_FILE + '。');
    return EXIT_PREREQ;
  }
  if (!exists(BUILT_PAGE)) {
    console.error('错误：找不到构建产物 ' + BUILT_PAGE + '——这是“还没构建”，不是数据损坏。');
    console.error('请先构建再校验：');
    console.error('  bundle exec jekyll build');
    console.error('  node tools/check-audio-line.js');
    return EXIT_PREREQ;
  }

  var loaded = loadData();
  var dataOk = report(1, '数据文件可解析', loaded.problems, loaded.note);
  if (!dataOk) {
    console.log('\n校验 2-' + CHECK_COUNT + ' 跳过：数据文件不可用时其余校验无从下手。');
    console.log('失败：1 项未通过（校验 1）。');
    return EXIT_FAILED;
  }

  var ctx = loaded.context;
  var failed = [];
  CHECKS.forEach(function (check, index) {
    var num = checkNumber(index);
    var outcome = check.run(ctx);
    if (!report(num, check.title, outcome.problems, outcome.note)) {
      failed.push(num);
    }
  });

  if (failed.length > 0) {
    console.log('\n失败：' + failed.length + ' 项未通过（校验 ' + failed.join('、校验 ') + '）。');
    return EXIT_FAILED;
  }
  console.log('\n通过：' + CHECK_COUNT + '/' + CHECK_COUNT + ' 项校验通过。');
  return EXIT_OK;
}

process.exitCode = main(process.argv);

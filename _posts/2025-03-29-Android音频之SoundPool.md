---
title: Android音频之SoundPool
tags: Android Audio SoundPool
---

`SoundPool` 专为快速播放短音频（游戏音效、按钮点击声）设计，通过预加载音频到内存实现低延迟播放。支持同时播放多个音频流（默认最多 10 个），适合需要频繁触发音效的场景。

## 能控制什么

- 音量与声道平衡：`play()` 设置左/右声道音量（范围 0.0-1.0）。
- 循环与速率：循环次数（`-1` 无限循环）、播放速率（1.0 为正常速度）。
- 优先级管理：高优先级音频在资源紧张时优先播放。
- 资源生命周期：`load()` 加载音频，`release()` 释放资源，避免内存泄漏。建议在 `onStop()` 或 `onDestroy()` 中释放资源。

## 适用场景

- 游戏开发：射击声、跳跃声、爆炸声这类需要快速响应的即时反馈音效；背景音乐或风声、引擎声这类环境音效。
- 应用交互增强：按钮点击声、页面切换声这类 UI 反馈；消息提醒、任务完成提示音这类通知提示。

## 快速上手

1. 初始化 `SoundPool`：

```java
// Android 5.0+推荐使用Builder方式
AudioAttributes attributes = new AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_GAME) // 音效类型
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build();
SoundPool soundPool = new SoundPool.Builder()
    .setMaxStreams(10) // 最大并发流数
    .setAudioAttributes(attributes)
    .build();
   ```

2. 加载音频资源：

```java
int soundId = soundPool.load(context, R.raw.sound_effect, 1); // 优先级为1
   ```

3. 播放与控制：

```java
// 播放音频（ID为soundId，不循环，正常速率）
int streamId = soundPool.play(soundId, 1.0f, 1.0f, 1, 0, 1.0f);
// 暂停/恢复/停止
soundPool.pause(streamId);
soundPool.resume(streamId);
soundPool.stop(streamId);
   ```

## 接口详解

### 初始化

```java
// Android 5.0+推荐方式（使用Builder）
SoundPool soundPool = new SoundPool.Builder()
    .setMaxStreams(5) // 最大并发流数（建议根据场景设置）
    .setAudioAttributes(new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_GAME) // 音效类型
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build())
    .build();
```

`setMaxStreams` 限制同时播放的音频数量，避免 CPU 过载。

### 加载音频资源

```java
public int load(String path, int priority);
public int load(Context context, int resId, int priority)
public int load(AssetFileDescriptor afd, int priority)
public int load(FileDescriptor fd, long offset, long length, int priority)
```

参数：

- `String path`：音频文件的路径
- `Context context`：应用程序上下文
- `int resId`：资源 ID
- `AssetFileDescriptor afd`：一个资产文件描述符
- `FileDescriptor fd`：一个文件描述符对象
- `int priority`：声音的优先级。目前没有效果。为将来的兼容性，请使用值 1。

支持从 res、Asset、文件路径等多种方式加载。返回值是一个 sound ID。

### 播放音频

```java
int streamId = soundPool.play(
    soundId,   // 加载返回的音频ID
    1.0f,      // 左声道音量（0.0-1.0）
    1.0f,      // 右声道音量
    1,         // 优先级（数值越高越优先）
    0,         // 循环次数（0不循环，-1无限循环）
    1.0f       // 播放速率（0.5-2.0，1.0为正常速度）
);
```

`streamId` 用于后续控制播放（暂停、恢复、停止）。优先级仅在超过 `maxStreams` 时决定是否中断低优先级音频。

### 播放控制

```java
// 暂停指定音频流
soundPool.pause(streamId); 

// 恢复播放
soundPool.resume(streamId);

// 停止播放（无法恢复）
soundPool.stop(streamId);

// 设置循环次数（需在play()后调用）
soundPool.setLoop(streamId, -1); // -1无限循环

// 动态调整音量（左/右声道）
soundPool.setVolume(streamId, 0.5f, 0.8f);
```

`pause()` 和 `stop()` 要传 `play()` 返回的 `streamId`，不是 `soundId`。

### 资源释放

```java
soundPool.release(); // 释放所有音频资源
soundPool = null;    // 避免内存泄漏
```

在 Activity 的 `onDestroy()` 或 `onStop()` 中调用。

## 完整使用示例

```java
import android.media.SoundPool;

public class SoundManager {
    private SoundPool soundPool;
    private int soundId;
    private int streamId;

    public void init(Context context) {
        soundPool = new SoundPool.Builder()
            .setMaxStreams(3)
            .setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .build())
            .build();

        soundId = soundPool.load(context, R.raw.button_click, 1);
    }

    public void play() {
        if (soundPool != null) {
            streamId = soundPool.play(soundId, 1.0f, 1.0f, 1, 0, 1.0f);
        }
    }

    public void stop() {
        if (soundPool != null) {
            soundPool.stop(streamId);
        }
    }

    public void release() {
        if (soundPool != null) {
            soundPool.release();
            soundPool = null;
        }
    }
}
```

## 注意事项

- 音频文件限制：单文件需 ≤1MB，建议使用 OGG/WAV 格式短音效（如游戏音效）。长音频用 `MediaPlayer` 或 `ExoPlayer`。
- 版本兼容性：Android 5.0+ 必须使用 `SoundPool.Builder`，用 `AudioAttributes` 替代旧的构造函数；旧版本可用 `new SoundPool(maxStreams, type, quality)`。
- 内存管理：及时释放资源避免内存泄漏；避免高频加载/卸载音频，建议预加载常用音效。
- 优先级问题：当前版本优先级参数未生效，通过 `maxStreams` 控制并发。
- 音效间隔管理：通过标志位和 `Handler` 控制播放间隔，避免高频重复播放导致的音效重叠。

```java
private boolean isSoundPlaying = false;
public void playWithInterval(int intervalMs) {
    if (!isSoundPlaying) {
        isSoundPlaying = true;
        soundPool.play(soundId, 1.0f, 1.0f, 0, 0, 1.0f);
        new Handler().postDelayed(() -> isSoundPlaying = false, intervalMs);
    }
}
   ```

- 封装与错误处理：建议封装 `SoundPoolManager` 类统一管理资源加载、播放和异常捕获（如 `IllegalStateException`）。

## 与其他音频类的对比

| 特性 | SoundPool | MediaPlayer | AudioTrack |
|---|---|---|---|
| **适用场景** | 短音效、高频播放 | 长音频、背景音乐 | 低延迟音频流 |
| **内存占用** | 低（预加载到内存） | 高 | 中等 |
| **并发播放** | 支持多流 | 单流 | 支持多流 |
| **延迟** | 极低 | 较高 | 最低 |

## C++ 层示例

源码路径：

> libsoundpool.so
> frameworks/base/media/jni/soundpool/tests/soundpool_stress.cpp

只能系统 native 层使用，NDK 不能使用，无法直接依赖这个动态库。具体示例如下：

```C++
int loop = 1;
int maxStreams = 40; // change to have more concurrent playback streams
std::vector<std::string> finenames = {
    "/system/etc/test1.wav",
    "/system/etc/test2.wav",
    "/system/etc/test3.wav",
};
// create soundpool
audio_attributes_t aa = {
    .content_type = AUDIO_CONTENT_TYPE_MUSIC,
    .usage = AUDIO_USAGE_MEDIA,
};
auto soundPool = std::make_unique<SoundPool>(maxStreams, aa);

std::vector<int32_t> soundIDs;
for (auto filename : filenames) {
    struct stat st;
    if (stat(filename, &st) < 0) {
        printf("ERROR: cannot stat %s\n", filename);
        return;
    }
    const uint64_t length = uint64_t(st.st_size);
    const int inp = open(filename, O_RDONLY);
    if (inp < 0) {
        printf("ERROR: cannot open %s\n", filename);
        return;
    }
    printf("loading (%s) size (%llu)\n", filename, (unsigned long long)length);
    const int32_t soundID = soundPool->load(
            inp, 0 /*offset*/, length, 0 /*priority - unused*/);
    if (soundID == 0) {
        printf("ERROR: cannot load %s\n", filename);
        return;
    }
    close(inp);
    soundIDs.emplace_back(soundID);
    printf("loaded %s soundID(%d)\n", filename, soundID);
}
// create stream & get Id (playing)
const float maxVol = 1.f;
const float silentVol = 0.f;
const int priority = 0; // lowest
const float rate = 1.f;  // normal

// Loading is done by a SoundPool Worker thread.
// TODO: Use SoundPool::setCallback() for wait

for (int32_t soundID : soundIDs) {
    for (int i = 0; i <= repeat; ++i) {
        while (true) {
            const int32_t streamID =
                soundPool->play(soundID, silentVol, silentVol, priority, 0 /*loop*/, rate);
            if (streamID != 0) {
                const int32_t events = gCallbackManager.getNumberEvents(soundID);
                if (events != 1) {
                   printf("WARNING: successful play for streamID:%d soundID:%d"
                          " but callback events(%d) != 1\n", streamID, soundID, events);
                   ++gWarnings;
                }
                soundPool->stop(streamID);
                break;
            }
            usleep(1000);
        }
        printf("[%d]", soundID);
        fflush(stdout);
    }
}

// check and play (overlap with above).
std::vector<int32_t> streamIDs;
for (int32_t soundID : soundIDs) {
    for (int i = 0; i <= repeat; ++i) {
        printf("\nplaying soundID=%d", soundID);
        const int32_t streamID =
                soundPool->play(soundID, maxVol, maxVol, priority, loop, rate);
        if (streamID == 0) {
            printf(" failed!  ERROR");
            ++gErrors;
        } else {
            printf(" streamID=%d", streamID);
            streamIDs.emplace_back(streamID);
        }
    }
}

for (int32_t streamID : streamIDs) {
    soundPool->stop(streamID);
}

for (int32_t soundID : soundIDs) {
    soundPool->unload(soundID);
}

```

## 相关源码路径

frameworks/base/media/java/android/media/SoundPool.java
frameworks/base/media/jni/soundpool/android_media_SoundPool.cpp
frameworks/base/media/jni/soundpool/SoundPool.cpp

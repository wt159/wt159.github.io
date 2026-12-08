---
title: Android音频之AAudio
tags: Android Audio AAudio
---

AAudio 是 Android 提供的原生音频 API，专为低延迟、高性能音频应用而设计，自 Android O（8.0）起引入，**逐步取代 OpenSL ES**。它是 C 风格的 API，允许开发者直接访问底层音频硬件；相比 Java 层的 `AudioTrack`、`MediaPlayer`，在延迟、资源开销和实时性方面有显著优势，适合专业音频、音乐制作、语音通信和游戏。

- 低延迟优先：通过 `AAUDIO_PERFORMANCE_MODE_LOW_LATENCY` 模式实现**<10ms 延迟**。
- 独占模式：`AAUDIO_SHARING_MODE_EXCLUSIVE` 直接访问硬件，但**需处理设备占用冲突**。
- 智能缓冲：动态调整缓冲区大小，平衡 `underrun` 和延迟。

## 核心概念与组件

- `AAudioStream`：代表一个音频流，可以用于播放或录制音频数据。应用程序通过它写入或读取 PCM 数据。
- `AAudioStreamBuilder`：用于构建 `AAudioStream`，可以设置采样率、通道数、音频格式、共享模式（共享或独占）等参数。
- 流回调（Stream Callback）：注册回调函数后，音频数据准备就绪时应用会获得通知，用来做实时音频处理和低延迟播放。回调函数在独立的线程上运行，确保音频流的连续性。
- 共享模式 vs 独占模式：共享模式允许多个应用共享同一个音频硬件资源，适用于一般多媒体播放场景；独占模式能提供更低延迟，通常用于实时性要求较高的专业应用。

## Getting Started

根据 Android NDK 开发指南的说明，使用 AAudio 的基本步骤如下：

1. 创建 `AAudioStreamBuilder`，设置所需的参数：

```c
AAudioStreamBuilder *builder = nullptr;
 aaudio_result_t result = AAudio_createStreamBuilder(&builder);
 if (result != AAUDIO_OK) {
     LOGE("Error creating stream builder: %s", AAudio_convertResultToText(result));
 }

AAudioStreamBuilder_setFormat(builder, AAUDIO_FORMAT_PCM_I16);
AAudioStreamBuilder_setChannelCount(builder, 2); // stereo
AAudioStreamBuilder_setSampleRate(builder, 48000); // 48KHz
AAudioStreamBuilder_setErrorCallback(builder, ::errorCallback, this);
AAudioStreamBuilder_setDeviceId(builder, playbackDeviceId_);  // 选择设备 可以通过 Java AudioManager获取设备Id
AAudioStreamBuilder_setDirection(builder, AAUDIO_DIRECTION_OUTPUT);  // 选择 输入 or 输出
AAudioStreamBuilder_setSharingMode(builder, AAUDIO_SHARING_MODE_SHARED);// 设置模式：共享模式或独占模式
// 默认设备Id是 0; AAUDIO_UNSPECIFIED
// 默认方向是输出; AAUDIO_DIRECTION_OUTPUT
// 默认模式是共享模式; AAUDIO_SHARING_MODE_SHARED
   ```

2. 使用 builder 打开 AAudio 流：

```c
AAudioStream* stream = NULL;
AAudioStreamBuilder_openStream(builder, &stream);

   ```

3. 启动播放。播放音频：

```c
AAudioStream_requestStart(stream);
// 写入 PCM 数据……
AAudioStream_write(stream, audioBuffer, bufferSize, timeoutNanos);
// 录制
AAudioStream_read(stream, audioBuffer, bufferSize, timeoutNanos);
   ```

   录制音频同理，调用 `AAudioStream_read` 获取数据。

4. 结束后关闭流并删除：

```c
AAudioStream_requestStop(stream);
AAudioStream_close(stream);
AAudioStreamBuilder_delete(builder);
   ```

5. 动态缓冲区调整：

```c
void optimizeBuffer(AAudioStream* stream) {
   int32_t burstSize = AAudioStream_getFramesPerBurst(stream);
   int32_t currentSize = AAudioStream_getBufferSizeInFrames(stream);

   if (AAudioStream_getXRunCount(stream) > 0) {
      AAudioStream_setBufferSize(stream, currentSize + burstSize);
   }
}
   ```

## 数据读写模式对比

| 模式 | 特点 | 适用场景 |
|---|---|---|
| 阻塞写入 | 保证数据完整性 | 精确时序控制 |
| 非阻塞写入 | 可能丢失数据 | 实时性优先 |
| 回调模式 | 自动触发数据请求 | 流式处理 |

回调模式示例：

```cpp
aaudio_data_callback_result_t dataCallback(
    AAudioStream* stream,
    void* userData,
    void* audioData,
    int32_t numFrames) {

    // 生成或处理音频数据
    generateSineWave(static_cast<float*>(audioData), numFrames);
    return AAUDIO_CALLBACK_RESULT_CONTINUE;
}

// 设置回调
AAudioStreamBuilder_setDataCallback(builder, dataCallback, nullptr);
```

## MMap 与 Legacy 判定

`AAudio` 根据这两个属性来判断系统是否支持 `MMap` 和 `Legacy`。车载音频这两个属性的值一般为 1（`AAUDIO_POLICY_NEVER`），**都不支持 `MMap` 和 `Legacy`**。

```c
/**
 * Read system property.
 * @return AAUDIO_UNSPECIFIED, AAUDIO_POLICY_NEVER or AAUDIO_POLICY_AUTO or AAUDIO_POLICY_ALWAYS
 */
int32_t AAudioProperty_getMMapPolicy();
#define AAUDIO_PROP_MMAP_POLICY           "aaudio.mmap_policy"

/**
 * Read system property.
 * @return AAUDIO_UNSPECIFIED, AAUDIO_POLICY_NEVER or AAUDIO_POLICY_AUTO or AAUDIO_POLICY_ALWAYS
 */
int32_t AAudioProperty_getMMapExclusivePolicy();
#define AAUDIO_PROP_MMAP_EXCLUSIVE_POLICY "aaudio.mmap_exclusive_policy"
```

## 兼容性方案

推荐使用 Google 的 **Oboe** 库：

```gradle
implementation 'com.google.oboe:oboe:1.7.0'
```

Oboe 自动选择 AAudio/OpenSL ES 后端，提供统一的 API 接口，内置 Glitch 消除算法。

## 参考资料

- [AAudio Getting Started - Android NDK](https://developer.android.google.cn/ndk/guides/audio/aaudio/aaudio?hl=zh-cn#getting-started)
- [Android AAudio 文档](https://source.android.google.cn/docs/core/audio/aaudio?hl=zh-cn)
- [Android AAudio 源码](http://androidxref.com/9.0.0_r3/xref/frameworks/av/media/libaaudio/include/aaudio/AAudio.h)

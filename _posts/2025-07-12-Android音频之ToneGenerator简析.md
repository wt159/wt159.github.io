---
title: Android音频之ToneGenerator简析
tags: Android Audio AudioTrack
---

`ToneGenerator` 生成 DTMF（双音多频）信号和呼叫监督音（忙音、回铃音）。它不播放预先录好的音频文件（MP3、WAV），而是程序化生成标准音调：两个正弦波叠加（DTMF），或一个特定频率和节奏的正弦波（呼叫监督音），直接向音频输出设备（扬声器、听筒）发送 PCM 流。

## 特点

| 特点 | 说明 |
|---|---|
| 程序化生成 | 音调实时计算生成，不依赖外部音频文件，应用体积更小，响应更即时 |
| 标准化音调 | 遵循 ITU-T（国际电信联盟）的相关建议，生成符合全球电信标准的音调，确保与其他设备兼容 |
| 简单易用 | API 直观，通常一行代码播放一个音调 |
| 低延迟 | 直接驱动音频硬件，延迟很低，适合拨号键盘这类需要即时反馈的场景 |

## 用途

- DTMF 拨号音：按下拨号盘上的键（`1`、`2`、`#`、`*`）听到的就是 `ToneGenerator` 生成的 DTMF 音，用于在模拟电话线上传输号码信息。数字 `5` 由 1336Hz 和 770Hz 两个正弦波叠加而成。
- 呼叫进展音（Call Progress Tones）：模拟传统电话的状态提示音。
  - 拨号音（`TONE_DIAL`）：连续的“嘟”声，表示可以开始拨号。
  - 回铃音（`TONE_SUP_RINGTONE`）：周期性的“嘟、嘟”声，表示对方电话正在响铃。
  - 忙音（`TONE_SUP_BUSY`）：短促的“嘟、嘟、嘟”，表示对方正在通话中或线路忙。
  - 拥塞音（`TONE_SUP_CONGESTION`）：比忙音更慢的“嘟、嘟”声，表示网络拥塞。
- 应用内提示音：非常简短、无需定制、系统级的提示音（一个简单的“嘀”声），用 `ToneGenerator` 比 `SoundPool` 或 `MediaPlayer` 更轻量。

## 使用流程

1. 创建实例：
    ```java
    // 参数1: 流类型，通常使用 STREAM_DTMF，与通话音量关联
    // 参数2: 音量大小，范围是 0-100，通常直接设置为最大音量 100
    ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_DTMF, 100);
    ```
    `STREAM_DTMF` 类型的音频流会自动与通话音量轨道关联，音量由“通话音量”滑块控制，扬声器关闭时默认从听筒播出，适合电话场景。

2. 播放音调：
    ```java
    // 参数1: 音调类型，来自 ToneGenerator 的常量，如 TONE_DTMF_0, TONE_SUP_BUSY
    // 参数2: 持续时间（毫秒）。-1 表示播放直到手动停止
    tg.startTone(ToneGenerator.TONE_DTMF_0, 200); // 播放数字‘0’的音，持续200ms
    ```

3. 停止播放：设了固定时长（如 200ms）会在时间到后自动停止；设成 `-1` 必须手动停止：
    ```java
    tg.stopTone(); // 停止当前正在播放的音调
    ```

4. 释放资源：`ToneGenerator` 直接访问音频硬件，是稀缺资源，用完必须释放，否则可能导致其他应用无法发声或系统资源泄漏。
    ```java
    tg.release(); // 非常重要！
    ```

## 示例（拨号键盘）

```java
public class DialerActivity extends AppCompatActivity {

    private ToneGenerator mToneGenerator;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_dialer);

        // 初始化ToneGenerator，音量设置为最大（100）
        mToneGenerator = new ToneGenerator(AudioManager.STREAM_DTMF, 100);
    }

    // 假设一个按钮的点击事件，按钮的tag设置为对应的DTMF音常量（如TONE_DTMF_1）
    public void onDigitButtonClicked(View view) {
        int toneType = Integer.parseInt(view.getTag().toString());
        // 播放一个短暂的DTMF音，持续120毫秒
        mToneGenerator.startTone(toneType, 120);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        // 确保释放资源
        if (mToneGenerator != null) {
            mToneGenerator.release();
            mToneGenerator = null;
        }
    }
}
```

## 注意事项

- 资源管理与释放：底层实现持有音频硬件资源，必须调用 `release()`，最好放在 `onPause()` 或 `onDestroy()` 这类生命周期方法里。不释放会导致其他音频应用（包括 MediaPlayer）无法播放声音，甚至引发系统级问题。
- 音量控制：`STREAM_DTMF` 的音量取决于用户的通话音量设置，不是媒体音量或铃声音量。通话音量调到静音时 `ToneGenerator` 也不会出声。
- 音调定制性差：只能播放类常量里预设的几十种音调，不能生成任意频率、任意波形（方波、锯齿波）。要自定义音调得用 `AudioTrack` 自己算 PCM 数据。
- 并发播放：一个 `ToneGenerator` 实例一次只能播放一个音调。在前一个音调结束前播放新音调，行为未定义（可能被忽略，也可能中断前一个）。
- 系统资源限制：系统对同时存在的 `ToneGenerator` 实例数量有限制，所以必须及时释放。

## 与 AudioTrack 对比

| 特性 | ToneGenerator | AudioTrack |
| :--- | :--- | :--- |
| **目的** | 播放**预定义**的标准音调（DTMF，呼叫音） | 播放**自定义**的 PCM 音频数据 |
| **易用性** | **高**，API 极其简单 | **低**，需要处理音频格式、数据写入、线程管理等 |
| **灵活性** | **低**，只能播放固定的音调 | **极高**，可以生成和播放任何声音 |
| **资源占用** | 占用系统音调生成资源 | 占用通用音频播放资源 |
| **适用场景** | 拨号盘、电话状态模拟、简单系统提示音 | 音乐播放器、游戏音效、任何需要自定义音频的场景 |

## 源码路径

frameworks/base/media/java/android/media/ToneGenerator.java

frameworks/base/core/jni/android_media_ToneGenerator.cpp

frameworks/av/media/libaudioclient/ToneGenerator.cpp

frameworks/av/services/audiopolicy/engine/common/src/EngineDefaultConfig.h#108

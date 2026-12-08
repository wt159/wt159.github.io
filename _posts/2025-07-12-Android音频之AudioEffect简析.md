---
title: Android音频之AudioEffect简析
tags: Android AAOS Audio AudioEffect
---

平台：高通 8295，Android 13，AAOS。

`AudioEffect` 是基类，定义效果器的控制接口。效果器附加到音频轨道（`AudioTrack`、`AudioRecord`、`MediaPlayer`）上，实时处理流过该轨道的音频数据，相当于在音频数据从源（应用、麦克风）到目的地（扬声器、耳机）的路径上插一个处理节点。

## 特点

| 特点 | 说明 |
|---|---|
| 实时处理 | 效果处理是实时进行的，延迟极低，不会中断音频流 |
| 链路集成 | 效果器直接集成在 Android 音频流水线中，由底层原生代码处理，效率远高于在 Java 层处理 PCM 数据 |
| 标准化接口 | 不同的音效（均衡器、重低音、虚拟化等）共用一套控制接口 |
| 会话 ID 绑定 | 效果器通过音频会话 ID（Audio Session ID）绑定到特定音频流，相同会话 ID 的音频流共享同一组效果器 |

## 子类

Android 内置的音效都是 `AudioEffect` 的子类：

- `Equalizer`：均衡器，调节不同频率段的增益（Gain），可以提升或衰减低音、高音。
  - `getNumberOfBands()`: 获取支持的频段数量。
  - `getCenterFreq(band)`: 获取特定频段的中心频率。
  - `setBandLevel(band, level)`: 设置特定频段的增益值。
  - `getBandLevel(band)`: 获取特定频段的当前增益值。
- `BassBoost`：重低音增强。
  - `setStrength(strength)`: 设置增强强度（0-1000）。
  - `getStrength()`: 获取当前强度。
- `Virtualizer`：虚拟化，通过耳机或扬声器提供更宽广的声场和环绕声体验。
  - `setStrength(strength)`: 设置虚拟化强度（0-1000）。
  - `getStrength()`: 获取当前强度。
- `PresetReverb`：预设混响，模拟大厅、洞穴、舞台等环境的声学特性。
  - `setPreset(preset)`: 设置混响预设（如 `PRESET_LARGEROOM`）。
  - `getPreset()`: 获取当前预设。
- `EnvironmentalReverb`（**已弃用**）：更高级的环境混响，允许调节房间大小、衰减、反射等参数，已被更现代的架构取代。
- `Visualizer`：**不是效果器，是分析器**，继承自 `AudioEffect` 是因为同样要附加到音频流上。用于取音频流的波形或频域数据（FFT），做频谱动画这类可视化。
  - `setDataCaptureListener(listener, rate, waveform, fft)`: 设置数据捕获监听器，定期回调波形或 FFT 数据。
  - `getWaveForm(byte[] waveform)`: 获取波形数据（已弃用，推荐用监听器方式）。
  - `getFft(byte[] fft)`: 获取 FFT 数据（已弃用，推荐用监听器方式）。
- `LoudnessEnhancer`：响度增强器，基于心理声学模型提高整体响度。
- `NoiseSuppressor`（NS）和 `AcousticEchoCanceller`（AEC）：录音路径的效果器。
  - `NoiseSuppressor` (NS): 噪声抑制，用于消除背景噪声（如风扇声、键盘声）。
  - `AcousticEchoCanceller` (AEC): 声学回声消除，用于消除扬声器播放的声音被麦克风再次捕获产生的回声（在语音通话中至关重要）。
  - 这两个效果器不一定在所有设备上都可用，**使用前必须通过 `isAvailable()` 检查**。

## 使用流程（以 Equalizer 为例）

1. 取音频会话 ID：`MediaPlayer` 用 `mp.getAudioSessionId()`；自己创建 `AudioTrack` 时在构造时指定一个非 0 的会话 ID，或者用系统分配的。
2. 检查可用性（可选）：`Equalizer.getNumberOfEffects()` 查看设备上支持的均衡器总数。
3. 创建效果器实例：
    ```java
    int audioSessionId = mediaPlayer.getAudioSessionId();
    Equalizer equalizer = new Equalizer(0, audioSessionId); // 第一个0表示优先级
    equalizer.setEnabled(true); // 启用效果器
    ```
4. 配置效果器参数：
    ```java
    short numBands = equalizer.getNumberOfBands();
    short minLevel = equalizer.getBandLevelRange()[0]; // 最小增益值
    short maxLevel = equalizer.getBandLevelRange()[1]; // 最大增益值

    // 将第一个频段的增益设置为最大值的一半
    equalizer.setBandLevel((short)0, (short)((maxLevel - minLevel)/2));
    ```
5. 释放资源：不再需要时**必须释放效果器**。
    ```java
    equalizer.release();
    ```

## 注意事项

- 音频会话 ID（Audio Session ID）：效果器与音频流关联的唯一标识符。系统生成的音频流（`MediaPlayer`、`SoundPool`）会自动分配 ID。自己创建 `AudioTrack` 或 `AudioRecord` 时传入 `0`，系统会分配新 ID；传入已存在的 ID，则共享该音频上下文和效果链。
- 效果作用域：附加到某个会话 ID 的效果器会影响所有使用该会话 ID 的音频流，混音时很有用。想给每个音频流单独控制效果，就要为它们建不同的会话 ID。
- 可用性：不是所有设备都支持所有音效，使用前（尤其是 `NoiseSuppressor` 和 `AcousticEchoCanceller`）务必调用 `isAvailable()` 检查。`Visualizer` **需要 `android.permission.RECORD_AUDIO` 权限**，因为它会读取音频数据。
- 生命周期：效果器的生命周期由应用管理。关联的音频流被释放后，效果器不会自动释放，**必须手动调用 `release()`**，否则资源泄漏。
- 延迟：延迟很低，但加效果器仍会引入少量延迟，对延迟极其敏感的应用要考虑。

## 应用场景

- 音乐播放器：均衡器、重低音、虚拟化、可视化频谱。
- 视频播放器：增强音频体验，如电影模式的虚拟环绕声。
- 语音通话：AEC（回声消除）和 NS（降噪）是必备功能，通常由系统在底层自动处理，应用也可以通过这套 API 控制或检查。
- 音频录制：录制时加混响、降噪等效果。
- 游戏：给游戏音效加环境混响。

## 源码路径

frameworks/base/media/java/android/media/audiofx/AudioEffect.java
frameworks/base/media/jni/audioeffect/android_media_AudioEffect.cpp
frameworks/av/media/libaudioclient/AudioEffect.cpp
frameworks/av/services/audioflinger/AudioFlinger.cpp#3918
frameworks/av/media/libaudiohal/EffectsFactoryHalInterface.cpp
hardware/interfaces/audio/effect/all-versions/default/EffectsFactory.cpp
frameworks/av/media/libeffects/factory/EffectsFactory.c
frameworks/av/media/libeffects/factory/EffectsXmlConfigLoader.cpp
vendor/qcom/opensource/audio-hal-ar/primary-hal/configs/msmnile_au/audio_effects.xml
vendor/qcom/opensource/audio-hal-ar/primary-hal/audio-effects/post_proc/equalizer.c

## 示例

```java
package android.car.apitest.media;

import android.media.audiofx.AudioEffect;
import android.util.Log;
import java.util.UUID;

public class EffectFCEEqualizer extends AudioEffect {
    private static final String TAG = "EffectFCEEqualizer";
    public static final int PARAM_BAND_LEVEL = 0;
    public static final int PARAM_PROPERTIES = 1;
    public static final int PARAM_ALL = 2;
    public static final UUID EFFECT_TYPE_FCE_EQ_UUID = UUID.fromString("a0dac280-401c-11e3-9379-0002a5d5c51b");
    public static final UUID EFFECT_TYPE_FCE_EQ_TYPE = UUID.fromString("0bed4300-ddd6-11db-8f34-0002a5d5c51b");

    public EffectFCEEqualizer(int audioSession) throws IllegalStateException, IllegalArgumentException, UnsupportedOperationException, RuntimeException {
        super(EFFECT_TYPE_FCE_EQ_TYPE, EFFECT_TYPE_FCE_EQ_UUID, 0, audioSession);
        if (audioSession == 0) {
            Log.w("EffectFCEEqualizer", "WARNING: attaching a EffectFCEEqualizer to global output mix is deprecated!!");
        }
        this.setEnabled(true);
    }

    public EffectFCEEqualizer.Settings getAllLevels() throws IllegalStateException, IllegalArgumentException, UnsupportedOperationException {
        byte[] param = new byte[22];
        this.checkStatus(this.getParameter(2, param));
        EffectFCEEqualizer.Settings settings = new EffectFCEEqualizer.Settings();
        settings.curPreset = byteArrayToShort(param, 0);
        settings.bandLevels = new short[10];

        for(int i = 0; i < 10; ++i) {
            settings.bandLevels[i] = byteArrayToShort(param, 2 + 2 * i);
            Log.i("EffectFCEEqualizer", "getAllLevels, bandLevels[" + i + "] = " + settings.bandLevels[i]);
        }

        Log.i("EffectFCEEqualizer", "getAllLevels, curPreset = " + settings.curPreset);
        return settings;
    }

    public void setProperties(short preset_num) throws IllegalStateException, IllegalArgumentException, UnsupportedOperationException {
        int[] param = new int[1];
        short[] value = new short[1];
        param[0] = 1;
        value[0] = preset_num;
        Log.i("EffectFCEEqualizer", "setProperties, preset_num = " + preset_num);
        this.checkStatus(this.setParameter(param, value));
    }

    public void setBandLevel(short band, short level) throws IllegalStateException, IllegalArgumentException, UnsupportedOperationException {
        int[] param = new int[2];
        short[] value = new short[1];
        param[0] = 0;
        param[1] = band;
        value[0] = level;
        Log.i("EffectFCEEqualizer", "band = " + band + ", level = " + level);
        this.checkStatus(this.setParameter(param, value));
    }

    public short getBandLevel(short band) throws IllegalStateException, IllegalArgumentException, UnsupportedOperationException {
        Log.i("EffectFCEEqualizer", "band = " + band);
        short[] result = new short[1];
        EffectFCEEqualizer.Settings settings = this.getAllLevels();
        result[0] = settings.bandLevels[band];
        return result[0];
    }

    public void releaseEQ() throws IllegalStateException, IllegalArgumentException, UnsupportedOperationException {
        Log.w("EffectFCEEqualizer", "release EffectFCEEQ");
        this.release();
    }

    public static class Settings {
        public short curPreset;
        public short[] bandLevels = null;
    }
}
```

```java
private EffectFCEEqualizer mEqualizer = new EffectFCEEqualizer(0);
```

---
title: Android系统之AMessage
tags: Android AMessage AHandler ALooper
---

ALooper、AHandler、AMessage 是 Native 层实现的一套**异步消息机制**，用在多媒体框架（MediaCodec、NuPlayer）的线程间通信。设计理念和 Java 层的 Handler/Looper/Message 类似，面向 C++ 实现。

## 三个类

- `ALooper`：管理消息队列（MessageQueue）和线程循环，负责创建线程并持续从队列中取出消息分发给对应的 `AHandler`。`start()` 启动线程并进入消息循环（通过 `LooperThread` 实现），`registerHandler()` 把 `AHandler` 注册到 `ALooper`，建立绑定关系。支持两种运行模式：在调用线程运行（`runOnCallingThread`）或独立线程运行。
- `AHandler`：消息处理器基类，继承后实现 `onMessageReceived()` 定义具体业务逻辑。通过 `setID()` 与 `ALooper` 关联，每个 `AHandler` **必须绑定到一个 `ALooper` 实例**。`ALooper` 从队列取出消息后，根据消息的 `handler_id` 调用对应 `AHandler` 的 `onMessageReceived()`。
- `AMessage`：消息载体，支持 int32、string、Buffer 等多种数据类型，可指定目标 `AHandler`。`post()` 异步发送普通消息，`postAndAwaitResponse()` 发送需回复的消息并等待响应。**推荐通过 `AMessage::obtain()` 复用对象**，避免频繁内存分配。

## 协作流程

1. 初始化：创建 `ALooper` 实例并启动线程循环。

```c++
sp<ALooper> mLooper = new ALooper();
mLooper->start(false, true, ANDROID_PRIORITY_VIDEO);
     ```

   再把 `AHandler` 注册到 `ALooperRoster`（全局管理器），建立 ID 映射。

2. 消息发送：构造 `AMessage` 并指定目标 `AHandler`。

```c++
sp<AMessage> msg = new AMessage(kWhatEvent, mHandler);
msg->setInt32("value", 100);
msg->post();
     ```

   消息被插入 `ALooper` 的 MessageQueue。

3. 消息处理：`ALooper` 线程循环调用 `loop()`，从队列取出 `AMessage`，根据 ID 查找对应 `AHandler` 并触发 `onMessageReceived()`。

## 与 Java 层 Handler 的区别

| 特性 | Native 层（ALooper/AHandler/AMessage） | Java 层（Handler/Looper/Message） |
|---|---|---|
| 线程模型 | 需要显式注册 Handler 到 Looper，调用 `start()` 启动线程循环 | 主线程自动初始化 Looper |
| 内存管理 | 引用计数（`sp<>`）自动回收 | 依赖 JVM 垃圾回收 |
| 性能 | 更轻量，无 GC 开销，适合多媒体高吞吐场景 | 依赖 Java 虚拟机，适合常规异步任务 |
| 应用场景 | 多媒体框架、高性能场景 | UI 线程通信、常规异步任务 |
| 消息类型 | 支持需回复的消息（`postAndAwaitResponse` 同步等待） | 仅异步消息 |
| 跨进程支持 | 可通过 Binder 传递 `AMessage` | 不支持 |

## 应用场景

- NuPlayer 播放器：继承 `AHandler` 实现**媒体状态机**，处理解码、渲染等异步事件。
- MediaCodec 编解码：使用 `AMessage` 传递缓冲区数据和控制命令（如 FLUSH、STOP）。

设计上的三点好处：

- 解耦线程与任务：把耗时操作封装成 `AMessage`，由 `ALooper` 线程异步执行，**避免阻塞主线程**。
- 高效内存管理：通过引用计数（`sp<>` 智能指针）和对象池（`AMessage` 复用）减少资源消耗。
- 跨线程安全：通过**互斥锁（Mutex）**保护消息队列操作，保证多线程环境下的数据一致性。

## AMessage 接口

### 数据存取

基础类型存取：

```c++
// 设置数据
void setInt32(const char *name, int32_t value);
void setString(const char *name, const AString &value);
void setBuffer(const char *name, const sp<ABuffer> &buffer);

// 获取数据（返回bool表示是否存在）
bool findInt32(const char *name, int32_t *value) const;
bool findString(const char *name, AString *value) const;
bool findBuffer(const char *name, sp<ABuffer> *buffer) const;
   ```

通过键值对（`const char*`）实现强类型数据存取，支持 `int32_t`、`AString`、`ABuffer` 等常用类型。

复杂对象传递：

```c++
void setObject(const char *name, const sp<RefBase> &obj);
bool findObject(const char *name, sp<RefBase> *obj) const;
   ```

传递继承自 `RefBase` 的智能指针对象（如跨线程共享的媒体缓冲区）。

嵌套消息：

```c++
bool findMessage(const char *name, sp<AMessage> *msg) const;
   ```

构建消息链式处理逻辑（如把子任务结果封装为嵌套消息）。

### 消息投递与控制

异步投递：

```c++
status_t post(int64_t delayUs = 0);  // 延迟投递（单位微秒）
   ```

延迟 100ms 发送消息：

```c++
msg->post(100000);  // 用于定时任务或流量控制
     ```

同步通信：

```c++
status_t postAndAwaitResponse(sp<AMessage> *response);  // 发送并等待回复
bool senderAwaitsResponse(sp<AReplyToken> *replyID);    // 判断是否需要回复
status_t postReply(const sp<AReplyToken> &replyID);     // 返回响应消息
   ```

协作流程：发送端调用 `postAndAwaitResponse` **阻塞等待**；接收端通过 `senderAwaitsResponse` 检测是否需要回复；接收端构造响应消息并调用 `postReply`。

### 生命周期管理

对象复用：

```c++
static sp<AMessage> obtain();  // 从对象池获取实例
void recycle();                // 重置消息状态并回收至对象池
   ```

减少内存分配开销（类似 Java 层 `Message.obtain()` 的设计）。

深拷贝：

```c++
sp<AMessage> dup() const;  // 创建完全独立的副本
   ```

多线程环境下需要把相同消息发到不同 Handler 时用。

### 辅助功能

消息内容探查：

```c++
size_t countEntries() const;                          // 获取键值对总数
const char* getEntryNameAt(size_t index, Type *type); // 遍历消息字段
   ```

动态分析消息结构，适用于复杂状态机的日志输出。

目标标识操作：

```c++
void setWhat(uint32_t what);          // 设置消息类型标识
void setTarget(handler_id handlerID); // 指定接收Handler的ID
   ```

解耦消息内容与处理逻辑（类似 Java 层的 `Message.what` 机制）。

## 示例

### Java 层：子线程发送消息到主线程更新 UI

```java
// 主线程中初始化Handler（默认绑定主线程Looper）
Handler mainHandler = new Handler(Looper.getMainLooper()) {
    @Override
    public void handleMessage(Message msg) {
        if (msg.what == 1) {
            String result = (String) msg.obj;
            textView.setText(result); // 更新UI
        }
    }
};

// 子线程中发送消息
new Thread(() -> {
    // 模拟耗时操作
    SystemClock.sleep(3000);

    Message msg = Message.obtain();
    msg.what = 1;
    msg.obj = "任务完成";
    mainHandler.sendMessage(msg); // 发送消息到主线程
}).start();
```

主线程通过 `Looper.getMainLooper()` 获取 Looper；用 `Message.obtain()` 复用消息对象，设置 `what` 标识和 `obj` 数据载体；子线程持有主线程的 Handler 引用实现安全的 UI 更新。

### Native 层：自定义线程通过 ALooper 处理异步消息

```c++
// 继承AHandler实现消息处理器
class MyHandler : public AHandler {
public:
    enum MessageType { kWhatEvent = 1 };

protected:
    void onMessageReceived(const sp<AMessage> &msg) override {
        int32_t what;
        msg->findInt32("what", &what);
        if (what == kWhatEvent) {
            int32_t value;
            msg->findInt32("value", &value);
            ALOGD("收到Native消息，value=%d", value);
        }
    }
};

// 初始化ALooper和Handler
sp<ALooper> mLooper = new ALooper();
sp<MyHandler> mHandler = new MyHandler();

// 启动Looper线程并注册Handler
mLooper->setName("NativeLooper");
mLooper->start(false, true, ANDROID_PRIORITY_DEFAULT); 
mLooper->registerHandler(mHandler);

// 发送消息
sp<AMessage> msg = new AMessage(MyHandler::kWhatEvent, mHandler);
msg->setInt32("value", 100);
msg->post(); // 异步投递消息
```

用枚举值 `kWhatEvent` 作为消息标识；通过 `sp<>` 智能指针自动管理对象引用；推荐使用 `AMessage::setXXX` 设置数据类型，支持 int32、string、buffer；通过 `registerHandler()` 建立 Handler 与 Looper 的绑定关系。

### 进阶

Native 层同步通信：

```c++
// 发送端
sp<AMessage> response;
msg->postAndAwaitResponse(&response); // 阻塞等待响应

// 接收端
sp<AReplyToken> replyID;
if (msg->senderAwaitsResponse(&replyID)) {
    sp<AMessage> response = new AMessage;
    response->postReply(replyID); // 返回响应
}
```

Java 与 Native 交互：

```java
// 通过JNI获取NativeHandler指针
public native void sendNativeMessage(int value);

// Native实现
extern "C" JNIEXPORT void JNICALL
Java_com_example_NativeHandler_sendNativeMessage(JNIEnv* env, jobject, jint value) {
    sp<AMessage> msg = new AMessage(kWhatFromJava, mHandler);
    msg->setInt32("value", value);
    msg->post();
}
```

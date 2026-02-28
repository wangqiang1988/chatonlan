# 局域网聊天工具 (ChatOnLAN)

一款基于 Flask + WebSocket 的局域网即时通讯工具，支持文字聊天和文件传输。

## 功能特性

- 无需注册，输入昵称即可使用
- 创建/加入聊天室
- 实时文字聊天
- 文件传输（支持任意类型文件，最大 100MB）
- 多人同时在线

## 快速开始

```bash
# 克隆项目后进入目录
cd chatonlan

# 启动服务
docker-compose up -d --build

# 访问
http://<你的IP>:5001
```

## 使用方法

1. 打开网页，输入昵称（可选），点击"进入"
2. **创建聊天室**：输入聊天室名称，点击"创建"
3. **加入聊天室**：输入房间ID，点击"加入"
4. 发送消息或点击 📎 图标上传文件

## 技术栈

- 后端：Flask + Flask-SocketIO
- 前端：原生 JavaScript + Socket.IO
- 部署：Docker + Docker Compose

## 文件结构

```
chatonlan/
├── app/
│   ├── app.py              # 后端应用
│   ├── requirements.txt    # Python依赖
│   ├── templates/index.html # 前端页面
│   ├── static/            # 静态资源
│   │   ├── css/style.css
│   │   └── js/main.js
│   └── uploads/           # 上传的文件
├── Dockerfile
├── docker-compose.yml
└── README.md
```

## 配置

- 端口：5001（可在 docker-compose.yml 中修改）
- 上传文件大小限制：100MB
- 聊天记录存储：内存（重启后丢失）

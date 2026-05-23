# 球星卡收藏管理

一个支持多端同步的球星卡收藏管理网页应用。

## 功能特点

- 📱 响应式设计，支持手机、平板、电脑
- ☁️ Firebase 云同步，多端数据实时同步
- 🔍 多维度筛选：运动项目、年份、系列、球队
- 💰 价值追踪：记录入手价和当前估值
- 🖼️ 图片上传：为每张卡片添加照片

## 技术栈

- 前端：原生 HTML + CSS + JavaScript
- 后端：Firebase (Authentication + Firestore)
- 部署：Vercel

## 部署说明

### 1. Firebase 配置

编辑 `firebase-config.js`，填入你的 Firebase 项目配置：

```javascript
const firebaseConfig = {
    apiKey: "你的API密钥",
    authDomain: "你的项目ID.firebaseapp.com",
    projectId: "你的项目ID",
    storageBucket: "你的项目ID.firebasestorage.app",
    messagingSenderId: "发送者ID",
    appId: "应用ID"
};
```

### 2. Vercel 部署

#### 方式一：GitHub + Vercel（推荐）

1. 在 GitHub 创建新仓库，上传本项目代码
2. 登录 [Vercel](https://vercel.com)，点击 "New Project"
3. 导入 GitHub 仓库
4. 框架预设选择 "Other"
5. 点击 "Deploy"
6. 获得 `https://你的项目名.vercel.app` 网址

#### 方式二：直接上传

1. 登录 [Vercel](https://vercel.com)
2. 点击 "Add New..." → "Project"
3. 选择 "Import Git Repository" 下方的 "Continue with GitHub"
4. 或直接拖拽项目文件夹上传

### 3. 后续更新

修改代码后推送到 GitHub，Vercel 会自动重新部署。

## 使用说明

1. 打开部署后的网址
2. 点击右上角「登录」注册/登录账号
3. 登录后数据自动同步到云端
4. 在多台设备登录同一账号即可同步数据

## 本地开发

直接在浏览器中打开 `index.html` 即可本地预览。

注意：本地使用时数据保存在浏览器本地存储，如需云端同步请完成 Firebase 配置并登录。

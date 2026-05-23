// ============================================
// Firebase 配置文件
// ============================================
// 请按照下方说明填写你的 Firebase 项目配置
// 
// 获取方式：
// 1. 打开 https://console.firebase.google.com
// 2. 创建项目（或选择已有项目）
// 3. 点击左侧「项目设置」→「常规」
// 4. 滚动到「你的应用」→ 点击 Web 图标（</>）添加应用
// 5. 注册后复制 firebaseConfig 对象
// ============================================

const firebaseConfig = {
    apiKey: "AIzaSyBCHYaCv7Y36ydNdCkDMstPo0c9NKX-5zA",
    authDomain: "trading-card-with-ai.firebaseapp.com",
    projectId: "trading-card-with-ai",
    storageBucket: "trading-card-with-ai.firebasestorage.app",
    messagingSenderId: "487110305201",
    appId: "1:487110305201:web:2b5ca8c21f11c81a938990"
};

// ============================================
// 启用步骤（只需做一次）
// ============================================
//
// 1. 创建 Firebase 项目
//    → 打开 https://console.firebase.google.com
//    → 点击「添加项目」，输入项目名称，其余默认即可
//
// 2. 启用 Authentication
//    → 左侧菜单 → Build → Authentication
//    → 点击「开始使用」
//    → 在「登录方法」标签页中：
//      ✓ 启用「电子邮件/密码」
//      ✓ （可选）启用「Google」
//
// 3. 启用 Cloud Firestore
//    → 左侧菜单 → Build → Firestore Database
//    → 点击「创建数据库」
//    → 选择「测试模式」（先跑通，后续可改规则）
//    → 选择离你最近的区域
//
// 4. 注册 Web 应用
//    → 左侧菜单 → 项目设置（齿轮图标）→ 常规
//    → 滚动到底部「你的应用」区域
//    → 点击 Web 图标（</>）
//    → 输入应用昵称，点击「注册应用」
//    → 复制 firebaseConfig 对象，粘贴到上方
//
// 5. 配置 Firestore 安全规则（可选，建议）
//    → Firestore Database → 规则标签页
//    → 粘贴以下规则：
//    rules_version = '2';
//    service cloud.firestore {
//      match /databases/{database}/documents {
//        match /users/{userId}/cards/{cardId} {
//          allow read, write: if request.auth != null 
//            && request.auth.uid == userId;
//        }
//      }
//    }
//
// ============================================

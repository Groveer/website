import { defineConfig } from "vitepress";

export default defineConfig({
    lang: "zh-CN",
    title: "易上止正",
    description: "付出不亚于任何人的努力",

    lastUpdated: true,
    cleanUrls: true,
    ignoreDeadLinks: true,

    head: [
        ["meta", { name: "theme-color", content: "#646cff" }],
        [
            "script",
            {
                src: "https://cdn.usefathom.com/script.js",
                "data-site": "CBDFBSLI",
                "data-spa": "auto",
                defer: "",
            },
        ],
    ],

    sitemap: {
        hostname: "https://blog.groveer.com",
        lastmodDateOnly: false
    },

    themeConfig: {
        nav: nav(),

        outline: { label: "本页目录", level: [2, 4] },

        sidebar: {
            "/blog/": sidebarBlog(),
            "/linux-disk-manager/": sidebarLinuxDisk(),
            "/neovim/": sidebarNeovim(),
            "/pi-agent/": sidebarPiAgent(),
        },

        editLink: {
            pattern:
                "https://github.com/groveer/website/edit/main/docs/:path",
            text: "在 GitHub 上编辑此页",
        },

        socialLinks: [{ icon: "github", link: "https://github.com/groveer" }],

        footer: {
            message: "博客内容遵循 CC BY-NC-SA 4.0 协议。",
            copyright: "Copyright © 2022-至今 易上止正",
        },

        search: {
            provider: "local"
        },
    },
});

function nav() {
    return [
        {
            text: "博客",
            link: "/blog/toc",
        },
        {
            text: "专栏",
            items: [
                {
                    text: "linux 磁盘管理",
                    link: "/linux-disk-manager",
                },
                {
                    text: "Neovim 配置",
                    link: "/neovim",
                },
                {
                    text: "Pi Agent",
                    link: "/pi-agent",
                }
            ],
        },
        {
            text: "关于",
            link: "/about/about",
        },
        {
            text: "留言板",
            link: "/about/talk",
            activeMatch: "/about/talk"
        },
        {
            text: "友链",
            items: [
                {
                    text: "竹子",
                    link: "https://blog.justforlxz.com/",
                },
            ],
        },
    ];
}

function sidebarBlog() {
    return [
        {
            text: "Linux",
            collapsed: false,
            items: [
                {
                    text: "ArchLinux",
                    collapsed: false,
                    items: [
                        { text: "系统安装", link: "/blog/archlinux-install" },
                        { text: "系统配置", link: "/blog/archlinux-config" },
                        {
                            text: "安装 Nvidia 闭源驱动",
                            link: "/blog/archlinux-install-nvidia",
                        },
                        { text: "WSL2安装ArchLinux", link: "/blog/wsl2-archlinux" },
                    ],
                },
                {
                    text: "Deepin",
                    collapsed: false,
                    items: [
                        { text: "系统修复", link: "/blog/deepin-repair-system" },
                        { text: "正确使用日志记录", link: "/blog/how-to-use-logger" },
                    ],
                },
                { text: "创建 aria2 systemd 服务", link: "/blog/linux-aria2" },
                { text: "自动登陆", link: "/blog/linux-auto-login" },
                { text: "挂载小技巧", link: "/blog/linux-mount" },
                { text: "ssh 配置说明", link: "/blog/ssh" },
                { text: "网络管理", link: "/blog/linux-networkmanager" },
                { text: "zram & swap", link: "/blog/linux-zram" },
            ],
        },
        {
            text: "Develop",
            collapsed: false,
            items: [
                { text: "CMake 基础用法", link: "/blog/cmake-basic" },
                { text: "CMake 进阶用法", link: "/blog/cmake-advanced" },
                { text: "Qt 开发小技巧", link: "/blog/qt-tips" },
            ],
        },
        {
            text: "Tools",
            collapsed: false,
            items: [
                { text: "Git 小技巧", link: "/blog/git" },
                { text: "Latex 搭建", link: "/blog/latex" },
                { text: "n8n 部署及汉化", link: "/blog/n8n-deploy" },
                { text: "Qemu 工具", link: "/blog/qemu" },
                { text: "Bitwarden 使用指南", link: "/blog/bitwarden" },
            ],
        },
        {
            text: "IDE",
            collapsed: false,
            items: [
                { text: "VsCode 配置", link: "/blog/vscode" },
                { text: "Windows Neovim 配置", link: "/blog/windows-neovim-c" },
            ],
        },
    ];
}

function sidebarLinuxDisk() {
    return [
        {
            text: "前言",
            link: "/linux-disk-manager/index",
        },
        {
            text: "基础知识：分区、格式化、挂载点",
            link: "/linux-disk-manager/base-content",
        }
    ]
}

function sidebarNeovim() {
    return [
        {
            text: "前言",
            link: "/neovim/index",
        },
        {
            text: "Neovim 基础",
            link: "/neovim/basic",
        },
        {
            text: "二十分钟精通 Lua",
            link: "/neovim/lua",
        },
        {
            text: "Neovim 生态系统的核心优势",
            link: "/neovim/plugins",
        },
        {
            text: "Neovim 与 LSP",
            link: "/neovim/lsp",
        }
    ];
}

function sidebarPiAgent() {
    return [
        {
            text: "前言",
            link: "/pi-agent/index",
        },
        {
            text: "Pi 本体：极简 Agent Harness",
            link: "/pi-agent/core",
        },
        {
            text: "插件与配置：本地实测的 Pi 扩展",
            link: "/pi-agent/plugins",
        },
        {
            text: "Magpie：统一管理 AI API、MCP 与 Skill",
            link: "/pi-agent/magpie",
        },
        {
            text: "Codemode：把工具调用写成脚本",
            link: "/pi-agent/codemode",
        },
        {
            text: "Workflow：让 Pi 编排一组子代理",
            link: "/pi-agent/workflows",
        },
        {
            text: "Billion Context：上下文压缩与长会话",
            link: "/pi-agent/billion-context",
        }
    ];
}

---
title: "Harness Engineering 导论：从修改建议到补丁"
description: "以修复一个日期排序错误为例，拆解模型回答、工具调用与验证结果之间的工程环节。"
tldr: "以修复一个日期排序错误为例，拆解模型回答、工具调用与验证结果之间的工程环节。"
date: 2026-01-12
column: harness
series: claude-code
order: 0
commentKey: demo-00
tags: ["AI Agent","Harness Engineering"]
draft: false
---

博客首页把最早发布的文章放在了第一位。模型可以建议把日期倒序排列，但这条建议怎样变成一份经得起验证的补丁？

## 先复现错误

准备两篇日期分别为 1 月 10 日和 12 日的文章。首页第一条链接应当指向 12 日那篇，英文首页也要符合这个预期。

### 让模型看对文件

首页和归档页可能各自查询文章。先读两处实现，再决定是否修改共享函数。

## 让工具返回结果

工具负责写入补丁。运行时把测试结果交还模型，由模型决定是否继续修改。

```js
const newestFirst = (a, b) => b.date.getTime() - a.date.getTime()
```

## 怎样才算修好

构建成功只能说明网站能生成。还要检查两个首页的第一条链接，才能确认排序真的正确。

---
title: "Harness Engineering: From a Suggestion to a Patch"
description: "Follow a single bug fix to see what happens between a model response, a tool call, and a verified result."
tldr: "Follow a single bug fix to see what happens between a model response, a tool call, and a verified result."
date: 2026-01-12
column: harness
series: claude-code
order: 0
commentKey: demo-00
tags: ["AI Agent","Harness Engineering"]
draft: false
---

A blog lists its oldest post first. A model can suggest reversing the sort. How does that suggestion become a tested change?

## Start with a failing example

Create two posts dated January 10 and January 12. The first link on the homepage should lead to the January 12 post. Check the English page as well.

### Give the model the right context

The homepage and the archive might use different queries. Read both before changing a shared helper.

## Close the loop

A tool can apply the patch. The runtime passes the test result back to the model so it can decide what to do next.

```js
const newestFirst = (a, b) => b.date.getTime() - a.date.getTime()
```

## Verify the outcome

A successful build only tells us that the site compiled. Inspect the first link on both pages to confirm the behavior.

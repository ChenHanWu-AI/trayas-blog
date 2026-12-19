---
title: "When faster generation still feels slow"
description: "Two measurements explain why a short answer can feel slower on a higher-throughput system."
tldr: "Two measurements explain why a short answer can feel slower on a higher-throughput system."
date: 2026-01-10
column: compute
tags: ["LLMs"]
draft: false
---

## Measure the wait

Imagine two systems. A takes two seconds to produce the first token and generates another 40 tokens per second. B starts in half a second and generates another 20 tokens per second.

## Compare short answers

For 20 additional tokens, A takes about 2.5 seconds in total. B takes 1.5 seconds. For a long answer the ordering can reverse. These numbers are illustrative.

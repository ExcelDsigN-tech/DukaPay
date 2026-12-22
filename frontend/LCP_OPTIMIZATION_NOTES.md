# LCP Optimization Approach (#1028)

## Current Bottleneck

The hero `<h1>` is the LCP element. Initial JS evaluation blocks hero paint (2968ms vs 2500ms budget).

## Strategies Attempted

- Font preload links: URLs don't exist (next/font/local uses hashed paths)
- Inline `<style>`: Blocked by CSP nonce requirement
- `experimental.inlineCss`: No nonce on inlined styles
- Skip GeistMono preload: FCP regression

## Recommended Approach

Reduce initial JS bundle size on home page:

1. Code split hero component into separate chunk
2. Defer non-critical page sections below fold
3. Dynamic imports for heavy dependencies (charts, analytics)
4. Measure bundle size impact before/after via lighthouse-ci

## Next Steps

Profile hero paint timing on PR branch with lighthouse-ci workflow_dispatch.
Target: LCP ≤ 2500ms with no CSP budget changes.

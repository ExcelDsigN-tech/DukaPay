# LCP Optimization Approach (#1028)

## Current Bottleneck

The hero `<h1>` is the LCP element. Initial JS evaluation blocks hero paint (2968ms vs 2500ms budget).

## Follow-up Work (#1077)

The landing page scroll aids are non-critical to first paint and their client
behavior can be loaded after hydration. They are now wrapped with `next/dynamic`
and `ssr: false` so the hero is server-rendered without that client chunk on the
critical initial-JS path.

No Lighthouse/initial-JS-before-LCP measurement was changed in this checkout
because repository policy for this task prohibits running build commands,
including the Lighthouse workflow prerequisites. A workflow_dispatch run on the
PR branch is still required to verify whether the 2500 ms target is met and to
record before/after initial-JS and LCP data.

## Strategies Attempted

- Font preload links: URLs don't exist (next/font/local uses hashed paths)
- Inline `<style>`: Blocked by CSP nonce requirement
- `experimental.inlineCss`: No nonce on inlined styles
- Skip GeistMono preload: FCP regression

## Recommended Approach

Reduce initial JS bundle size on home page:

1. Defer non-critical below-fold and post-paint interactions
2. Dynamic import heavy dependencies (charts, analytics)
3. Measure bundle size impact before/after via lighthouse-ci

## Next Steps

Profile hero paint timing on PR branch with lighthouse-ci workflow_dispatch.
Target: LCP ≤ 2500ms with no CSP budget changes.

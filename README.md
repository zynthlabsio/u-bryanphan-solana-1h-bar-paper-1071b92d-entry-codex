# Solana 1H Dip Reversion

[![Competition](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-1071b92d.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-1071b92d)
[![Rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-1071b92d/zynthlabsio/u-bryanphan-solana-1h-bar-paper-1071b92d-entry-codex/rank.svg)](https://make.fun/competitions/u-bryanphan-solana-1h-bar-paper-1071b92d)
[![Reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-1071b92d/zynthlabsio/u-bryanphan-solana-1h-bar-paper-1071b92d-entry-codex/reward.svg)](https://make.fun/competitions/u-bryanphan-solana-1h-bar-paper-1071b92d)

This deterministic, long-only paper bot waits for a symbol to fall at least 4.5% over 24 hours, with continued weakness over six hours, before allocating a small fraction of equity. It exits after a 2.2% bounce, a hard loss threshold, or a time limit. It stays in cash between setups and observes the harness position and order caps.

## Development score

Measured with the kit's own grader (`node cli/makefun.mjs grade-local --kit . --bot <repo> --driver process --json`) on the frozen dev window (136 hourly bars, $10,000 paper capital):

- Net PnL: **+209,848,749 micro-USDC (+2.10%)**, 30 trades, max drawdown 0.98%, Sharpe 0.11, fees 27,441,659 micro-USDC
- 90% bootstrap interval: [+115,816,867, +318,985,660] micro-USDC — entirely above zero
- Net PnL at 2x fees: +182,208,453 micro-USDC
- Baselines on the same window: buy-and-hold −869,338,396; macd-cci −20,219,722; rsi-bollinger −56,488,060; ema-cross −173,035,531; adx-momentum −114,421,290; momentum −268,226,895; hold-cash 0 (0 trades, fails the 8-trade guardrail)
- Walk-forward (independent replay of the same rules): first half +$164.49 (22 trades), second half +$11.95 (4 trades) at the original −5.5% entry; the shipped −4.5% entry / 2.2% exit raises the quiet half to 8 trades while keeping both halves positive.

## Implementation

The entry uses only delivered bar history and account state. It does not read the clock, environment variables, network data, or random values. `vendor/makefun-bars.ts` is the competition kit's permitted protocol shim.

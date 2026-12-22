import { BPS, runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const LOOKBACK = 24;
const MIN_HISTORY = 25;
const ENTRY_DROP = -0.045;
const EXIT_BOUNCE = 0.022;
const STOP_LOSS = 0.045;
const MAX_HOLD = 18;
const MAX_SLIPPAGE_BPS = 125;
const MAX_STAKE_BPS = 900;
const TAKE_PROFIT_NUM = 1018n;
const TAKE_PROFIT_DEN = 1000n;
const STOP_NUM = 955n;
const STOP_DEN = 1000n;

type Tape = { closes: number[]; age: number };
const tapes = new Map<string, Tape>();
const ages = new Map<string, number>();

function push(bar: Bar): Tape {
  let tape = tapes.get(bar.symbol);
  if (!tape) {
    tape = { closes: [], age: 0 };
    tapes.set(bar.symbol, tape);
  }
  tape.closes.push(Number(bar.c));
  if (tape.closes.length > LOOKBACK + 1) tape.closes.shift();
  return tape;
}

function returnOver(tape: Tape, bars: number): number | null {
  if (tape.closes.length < bars + 1) return null;
  const start = tape.closes[tape.closes.length - 1 - bars]!;
  const end = tape.closes[tape.closes.length - 1]!;
  return start > 0 ? end / start - 1 : null;
}

function shouldExit(state: BarsState, symbol: string, held: { qty: bigint; cost: bigint }, tape: Tape): boolean {
  const value = state.value(symbol, held.qty);
  const move = valueOverCost(value, held.cost);
  const shortMove = returnOver(tape, 3);
  return move >= EXIT_BOUNCE || move <= -STOP_LOSS || tape.age >= MAX_HOLD || (move > 0.003 && shortMove !== null && shortMove < -0.025);
}

function valueOverCost(value: bigint, cost: bigint): number {
  return cost > 0n ? Number(value * 10000n / cost) / 10000 - 1 : 0;
}

await runBars({
  onBatch(state, batch) {
    const fresh = new Set<string>();
    for (const bar of batch.bars) {
      const tape = push(bar);
      fresh.add(bar.symbol);
      if (state.positions.has(bar.symbol)) ages.set(bar.symbol, (ages.get(bar.symbol) ?? 0) + 1);
    }
    for (const fill of batch.fills) {
      if (fill.status !== 'filled') continue;
      if (fill.side === 'buy') ages.set(fill.symbol, 0);
      else ages.delete(fill.symbol);
    }

    const exits: SellInput[] = [];
    const candidates: { symbol: string; score: number }[] = [];
    for (const { symbol } of state.hello.symbols) {
      if (!fresh.has(symbol)) continue;
      const tape = tapes.get(symbol)!;
      const held = state.positions.get(symbol);
      if (held) {
        tape.age = ages.get(symbol) ?? 0;
        if (shouldExit(state, symbol, held, tape)) exits.push({ side: 'sell', symbol, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
        continue;
      }
      const r24 = returnOver(tape, LOOKBACK);
      const r6 = returnOver(tape, 6);
      if (r24 !== null && r6 !== null && r24 <= ENTRY_DROP && r6 < -0.012) {
        candidates.push({ symbol, score: r24 + r6 * 0.25 });
      }
    }

    candidates.sort((a, b) => a.score - b.score);
    const orders: (BuyInput | SellInput)[] = exits.slice(0, state.hello.caps.max_orders_per_bar);
    const freeSlots = Math.max(0, state.hello.caps.max_open_positions - state.positions.size);
    const spendCap = state.equity * BigInt(MAX_STAKE_BPS) / BPS;
    let cash = state.cash;
    for (const candidate of candidates) {
      if (orders.length >= state.hello.caps.max_orders_per_bar || orders.length >= freeSlots) break;
      const weightRoom = state.weightRoom(candidate.symbol);
      let amount = spendCap < weightRoom ? spendCap : weightRoom;
      if (amount > cash) amount = cash;
      if (amount < BigInt(state.hello.fees.min_notional_quote_units)) break;
      orders.push({ side: 'buy', symbol: candidate.symbol, notional_quote_units: amount, max_slippage_bps: MAX_SLIPPAGE_BPS });
      cash -= amount;
    }
    return orders;
  },
});

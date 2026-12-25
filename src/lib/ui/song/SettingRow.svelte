<script lang="ts">
  import { amHelp } from '../../core/abundant/help';
  import { amSchema, type AmProp } from '../../core/abundant/settings';
  import { tip } from '../help/tips.svelte';
  import Icon from '../Icon.svelte';
  import SettingRow from './SettingRow.svelte';
  let { prop, value, changed = false, onchange, onreset }: { prop: AmProp; value: unknown; changed?: boolean; onchange: (v: unknown) => void; onreset?: () => void } = $props();
  const id = $props.id();
  const nums = (s: string) => s.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite);
  const show = (v: unknown) => (Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x.join(' ') : x)).join(prop.t === 8 || prop.t === 11 ? ' / ' : ' ') : '');
  const clean = (v: number) => {
    if (!Number.isFinite(v)) return Number(value) || 0;
    v = Math.max(prop.min ?? -Infinity, Math.min(prop.max ?? Infinity, v));
    return prop.t === 0 ? Math.round(v) : v;
  };
  const items = $derived(prop.t === 17 && Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
  const kinds = $derived(prop.i ?? []);
  const put = (i: number, k: string, v: unknown) => onchange(items.map((it, n) => (n === i ? { ...it, [k]: v } : it)));
  let open = $state(false);
  const help = $derived(amHelp(prop));
  const WORD = ['', 'a little', 'some', 'a lot'];
  /** The same words as the tooltip, for reading without a mouse */ let told = $state(false);
  const itemOf = (it: Record<string, unknown>) => amSchema.items[it._constructorName as string];
  const label = (it: Record<string, unknown>) => {
    const d = itemOf(it)?.props.find((p) => p.p === 'data' || p.p === 'partType');
    const o = d?.e && amSchema.enums[d.e]?.find(([n]) => n === it[d.p])?.[1];
    return o ?? (it.id as string) ?? (it.curveId as string) ?? itemOf(it)?.text ?? '';
  };
</script>

<div class={['row', { changed }]}>
  <div class="name">
    <label for={id} {@attach tip(() => (told ? null : { title: prop.c, side: 'left', ...help }))}>{prop.c}</label>
    {#if help}<button class="q" aria-expanded={told} aria-label="What does {prop.c} do?" onclick={() => (told = !told)}>?</button>{/if}
  </div>
  <div class="ctl">
    {#if prop.t === 3}<input {id} type="checkbox" checked={!!value} onchange={(e) => onchange(e.currentTarget.checked)} />
    {:else if prop.e && (prop.t === 0 || prop.t === 1)}<select {id} class="field" {value} onchange={(e) => onchange(amSchema.enums[prop.e!][e.currentTarget.selectedIndex][0])}>{#each amSchema.enums[prop.e] ?? [] as [n, name] (n)}<option value={n}>{name}</option>{/each}</select>
    {:else if prop.t === 0 || prop.t === 1}<input {id} class="field mono num" type="number" step={prop.t === 0 ? 1 : 'any'} min={prop.min} max={prop.max} {value} onchange={(e) => onchange(clean(e.currentTarget.valueAsNumber))} />
    {:else if prop.t === 2}<input {id} class="field mono" value={value ?? ''} placeholder="Follows the main seed" onchange={(e) => (e.currentTarget.value.trim() ? onchange(e.currentTarget.value.trim()) : onreset ? onreset() : onchange(''))} />
    {:else if prop.t === 6 || prop.t === 9}<input {id} class="field mono" value={show(value)} onchange={(e) => onchange(nums(e.currentTarget.value))} />
    {:else if prop.t === 8 || prop.t === 11}<input {id} class="field mono" value={show(value)} {@attach tip('Two numbers with a space between them. A slash starts another pair, for another section.')} onchange={(e) => onchange(e.currentTarget.value.split(/[/|]/).map(nums).filter((l) => l.length))} />
    {:else if prop.t === 17}<button {id} class="btn" aria-expanded={open} onclick={() => (open = !open)}>{items.length} {items.length === 1 ? 'item' : 'items'}</button>{/if}
    {#if changed && onreset}<button class="btn quiet icon" onclick={onreset} aria-label="Put {prop.c} back" {@attach tip('Put it back to normal')}><Icon name="reset" size={15} /></button>{/if}
  </div>
</div>
{#if told && help}
  <div class="told">
    <p>{help.text}</p>
    {#if help.ends}<p class="dim">Low: {help.ends[0]}. High: {help.ends[1]}.</p>{/if}
    {#if help.moves}<p class="dim">Changes {help.moves.map(([n, k]) => `${n.toLowerCase()} (${WORD[k]})`).join(', ')}.</p>{/if}
    {#if help.more}<p class="dim">{help.more}</p>{/if}
    {#if help.tryIt}<p><b>Try this.</b> {help.tryIt}</p>{/if}
  </div>
{/if}
{#if open && prop.t === 17}
  <div class="items">
    {#each items as it, i (i)}
      <details>
        <summary><span>{label(it)}</span>{#if 'likelihood' in it}<span class="dim mono">{it.active === false ? 'off' : `× ${it.likelihood}`}</span>{/if}</summary>
        {#each itemOf(it)?.props ?? [] as p (p.p)}<SettingRow prop={p} value={it[p.p]} onchange={(v) => put(i, p.p, v)} />{/each}
        <button class="btn quiet" onclick={() => onchange(items.filter((_, n) => n !== i))}><Icon name="trash" size={15} />Remove</button>
      </details>
    {/each}
    <div class="add">{#each kinds.filter((k) => amSchema.items[k]) as k (k)}<button class="btn" onclick={() => onchange([...items, structuredClone(amSchema.items[k].def)])}><Icon name="plus" size={15} />{amSchema.items[k].text}</button>{/each}</div>
  </div>
{/if}

<style>
  .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 250px); gap: 12px; align-items: center; min-height: 44px; padding: 4px 0 4px 10px; border-bottom: 1px solid var(--line); }
  .changed { box-shadow: inset 3px 0 var(--sun); }
  .name { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .q { flex: none; width: 19px; height: 19px; padding: 0; border: 1px solid var(--line); border-radius: 50%; background: none; color: var(--dim); font-size: 11.5px; font-weight: 600; line-height: 1; }
  .q:hover, .q[aria-expanded='true'] { border-color: var(--ink); color: var(--ink); }
  .told { padding: 8px 12px 10px; margin-bottom: 4px; border-radius: 0 0 8px 8px; background: var(--sunk); font-size: 13px; }
  .told p { margin: 0 0 3px; max-width: 64ch; }
  .ctl { display: flex; align-items: center; gap: 4px; }
  input[type='checkbox'] { width: 20px; height: 20px; accent-color: var(--leaf); }
  .items { padding: 8px 0 12px 22px; border-bottom: 1px solid var(--line); }
  details { border-radius: 8px; }
  details[open] { background: var(--sunk); padding: 0 10px 10px; margin-bottom: 8px; }
  summary { display: flex; justify-content: space-between; padding: 7px 8px; cursor: pointer; font-weight: 550; }
  .add { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .btn { white-space: normal; }
  @media (pointer: coarse) { .q { width: 28px; height: 28px; font-size: 13px; } }
  @media (max-width: 560px) { .row { grid-template-columns: 1fr; gap: 3px; padding-block: 8px; } }
</style>

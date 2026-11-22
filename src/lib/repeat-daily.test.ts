import { describe, expect, it } from 'vitest';
import { saveForm } from './actions';
import { newForm } from './editor';
import { DAILY_HORIZON_DAYS, REPEAT_LABEL, occurrenceDates, planRepeats, repeatHint, repeatStart, withRepeats } from './repeat';
import type { Task } from '../types';

let n = 0;
const nid = () => 'd' + ++n;
const mk = (over: Partial<Task> = {}): Task => ({
  id: 'x' + ++n, date: '2026-11-13', time: '08:00', category: '待辦', title: '吃藥', note: '',
  done: false, delayDays: 0, createdAt: 1, updatedAt: 1, ...over,
});
const rep = (occ: string, extra = {}) => ({ seriesId: 'sd', freq: 'daily' as const, anchor: '2026-11-13', occurrence: occ, ...extra });

describe('每日重複：occurrenceDates', () => {
  it('每天一筆，起始日本身不含', () => {
    expect(occurrenceDates('2026-11-13', 'daily', '2026-11-13', '2026-11-17')).toEqual(['2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17']);
  });
  it('結束日期含當天', () => {
    expect(occurrenceDates('2026-11-13', 'daily', '2026-11-13', '2026-12-31', '2026-11-15')).toEqual(['2026-11-14', '2026-11-15']);
  });
  it('after 在很久以後：直接算對', () => {
    expect(occurrenceDates('2020-01-01', 'daily', '2026-11-09', '2026-11-11')).toEqual(['2026-11-10', '2026-11-11']);
  });
  it('after 比起始日早：從起始日開始，不排起始日之前', () => {
    expect(occurrenceDates('2026-11-13', 'daily', '2026-11-01', '2026-11-14')).toEqual(['2026-11-13', '2026-11-14']);
  });
  it('跨月、跨年、閏年 2 月', () => {
    expect(occurrenceDates('2026-12-30', 'daily', '2026-12-30', '2027-01-02')).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
    expect(occurrenceDates('2028-02-27', 'daily', '2028-02-27', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
  });
  it('跨夏令時間切換日不會少一天或多一天', () => {
    expect(occurrenceDates('2026-03-07', 'daily', '2026-03-07', '2026-03-10')).toEqual(['2026-03-08', '2026-03-09', '2026-03-10']);
    expect(occurrenceDates('2026-10-31', 'daily', '2026-10-31', '2026-11-03')).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
  });
});

describe('每日重複：planRepeats', () => {
  it('只排到今天 + 30 天', () => {
    const added = planRepeats([mk({ repeat: rep('2026-11-13') })], '2026-11-13', 5, nid);
    expect(added).toHaveLength(DAILY_HORIZON_DAYS);
    expect(added[0].date).toBe('2026-11-14');
    expect(added[added.length - 1].date).toBe('2026-12-13');
    expect(added[0]).toMatchObject({ title: '吃藥', time: '08:00', done: false });
  });
  it('再算一次不會重複排', () => {
    const first = mk({ repeat: rep('2026-11-13') });
    const added = planRepeats([first], '2026-11-13', 5, nid);
    expect(planRepeats([first, ...added], '2026-11-13', 6, nid)).toEqual([]);
  });
  it('過幾天再開：只補後面的', () => {
    const first = mk({ repeat: rep('2026-11-13') });
    const added = planRepeats([first], '2026-11-13', 5, nid);
    const later = planRepeats([first, ...added], '2026-11-20', 6, nid);
    expect(later.map((t) => t.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
  });
  it('被刪掉的那天不會排回來', () => {
    const a = mk({ repeat: rep('2026-11-13') });
    const b = mk({ date: '2026-11-14', deletedAt: 9, repeat: rep('2026-11-14') });
    const added = planRepeats([a, b], '2026-11-13', 5, nid);
    expect(added.map((t) => t.date)).not.toContain('2026-11-14');
    expect(added[0].date).toBe('2026-11-15');
  });
  it('結束日期過了就不排', () => {
    expect(planRepeats([mk({ repeat: rep('2026-11-13', { until: '2026-11-15' }) })], '2026-11-13', 5, nid).map((t) => t.date)).toEqual(['2026-11-14', '2026-11-15']);
  });
  it('每週、每月仍然是 60 天，不受每日影響', () => {
    const w = mk({ repeat: { seriesId: 'sw', freq: 'weekly', anchor: '2026-11-13', occurrence: '2026-11-13' } });
    expect(planRepeats([w], '2026-11-13', 5, nid)).toHaveLength(8);
  });
});

describe('每日重複：其他', () => {
  it('標籤與提示', () => {
    expect(REPEAT_LABEL.daily).toBe('每日');
    expect(repeatHint('daily', '2026-11-13')).toBe('每天重複');
  });
  it('新增每日重複：第一筆 + 補排 30 筆一起存', () => {
    const a = saveForm({ ...newForm('2026-11-13'), title: '吃藥', repeat: 'daily' }, undefined, 1, 'T1', [], 'S1')!;
    expect(a.changes.putTasks[0].repeat).toMatchObject({ seriesId: 'S1', freq: 'daily', anchor: '2026-11-13', occurrence: '2026-11-13' });
    expect(withRepeats(a, [], '2026-11-13', 2, nid).changes.putTasks).toHaveLength(1 + DAILY_HORIZON_DAYS);
  });
  it('每週改成每日：以這一筆原定日期為新的起始日', () => {
    const origin = { date: '2026-11-20', repeat: { seriesId: 's', freq: 'weekly' as const, anchor: '2026-11-13', occurrence: '2026-11-20' } };
    expect(repeatStart(origin, { repeat: 'daily', date: '2026-11-20' })).toEqual({ anchor: '2026-11-20', occurrence: '2026-11-20' });
  });
});

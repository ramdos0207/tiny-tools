import { describe, expect, it } from 'vitest';
import data from './data/jis.json';
import { Jis, jisClass, type JisData } from './jis';

const jis = new Jis(data as unknown as JisData);

describe('JIS の水準', () => {
  it.each([
    ['亜', '1-16-01', 1],
    ['腕', '1-47-51', 1],
    ['弌', '1-48-01', 2],
    ['熙', '1-84-06', 2],
    ['俱', '1-14-01', 3], // 2004 年の追加字
    ['𠮟', '1-47-52', 3],
    ['鷗', '1-94-69', 3],
    ['丂', '2-01-02', 4],
    ['𩸽', '2-93-44', 4],
  ])('%s は %s（第%i水準）', (ch, code, level) => {
    expect(jis.lookup(ch).x0213).toMatchObject({ code, level });
  });

  it('非漢字は水準なし。全角形でも引ける', () => {
    expect(jis.lookup('①').x0213).toMatchObject({ code: '1-13-01', level: null });
    expect(jis.lookup('，').x0213?.code).toBe('1-01-04');
  });

  it('結合文字の列（か゚）も1マスとして引ける', () => {
    expect(jis.lookup('か゚').x0213?.code).toBe('1-04-87');
  });

  it('補助漢字（JIS X 0212）', () => {
    expect(jis.lookup('丂').x0212).toMatchObject({ code: '16-01', kanji: true });
    expect(jis.lookup('亜').x0212).toBeNull();
    expect(jis.lookup('˘').x0212).toMatchObject({ kanji: false });
  });

  it('異体字セレクタが付いていれば除いて引く', () => {
    expect(jis.lookup('葛\u{E0100}').x0213?.code).toBe(jis.lookup('葛').x0213?.code);
  });

  it('どの表にもない字', () => {
    expect(jis.lookup('𠮷')).toEqual({ x0213: null, x0212: null });
  });

  it('jisClass で漢字の JIS 水準を分類する', () => {
    expect(jisClass(jis, '亜')).toBe('l1');
    expect(jisClass(jis, '弌')).toBe('l2');
    expect(jisClass(jis, '鷗')).toBe('l3');
    expect(jisClass(jis, '𩸽')).toBe('l4');
    expect(jisClass(jis, '𠮷')).toBe('out');
    expect(jisClass(jis, 'あ')).toBeNull();
    expect(jisClass(jis, '々')).toBeNull();
  });
});

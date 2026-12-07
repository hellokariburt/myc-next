import { canonicalizeBorough } from '../canonicalizeBorough';
import { ALL_BOROUGHS } from '../../types/api';

describe('canonicalizeBorough', () => {
  it('lowercases mixed-case borough names', () => {
    expect(canonicalizeBorough('Brooklyn')).toBe('brooklyn');
    expect(canonicalizeBorough('Manhattan')).toBe('manhattan');
    expect(canonicalizeBorough('Queens')).toBe('queens');
  });

  it('hyphenates spaced names so Staten Island matches its slug', () => {
    expect(canonicalizeBorough('staten island')).toBe('staten-island');
    expect(canonicalizeBorough('Staten Island')).toBe('staten-island');
  });

  it('leaves already-canonical slugs unchanged', () => {
    for (const b of ALL_BOROUGHS) {
      expect(canonicalizeBorough(b)).toBe(b);
    }
  });

  it('trims surrounding whitespace and collapses inner runs', () => {
    expect(canonicalizeBorough('  Brooklyn  ')).toBe('brooklyn');
    expect(canonicalizeBorough('staten   island')).toBe('staten-island');
  });

  it('normalizes but does not force non-boroughs into ALL_BOROUGHS', () => {
    const jc = canonicalizeBorough('jersey-city');
    expect(jc).toBe('jersey-city');
    expect(ALL_BOROUGHS).not.toContain(jc);
  });

  it('passes null/empty through', () => {
    expect(canonicalizeBorough(null)).toBeNull();
    expect(canonicalizeBorough('')).toBe('');
  });

  it('every canonicalized known borough is a member of ALL_BOROUGHS', () => {
    for (const raw of ['Manhattan', 'Brooklyn', 'Queens', 'bronx', 'staten island']) {
      expect(ALL_BOROUGHS).toContain(canonicalizeBorough(raw));
    }
  });
});

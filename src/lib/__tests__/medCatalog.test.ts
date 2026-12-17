import { COMMON_MEDS, searchMeds } from '../medCatalog';

describe('medication catalog', () => {
  it('has the 10 most common', () => {
    expect(COMMON_MEDS).toHaveLength(10);
  });
  it('finds names ignoring accents and case', () => {
    expect(searchMeds('acido')[0].name).toBe('AAS (ácido acetilsalicílico)');
    expect(searchMeds('LOSAR')[0].name).toBe('Losartana');
    expect(searchMeds('espironolact')[0].name).toBe('Espironolactona');
  });
  it('needs at least 2 letters', () => {
    expect(searchMeds('a')).toEqual([]);
  });
});

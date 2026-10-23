import { describe, expect, it } from 'vitest'
import { axes, initials, longDate, num, phone, som, variantLabel, variantState } from './format'

describe("pul va sonlar", () => {
  it("so'mni bo'shliq bilan ajratadi", () => {
    expect(som(189000)).toBe("189 000 so'm")
    expect(som(0)).toBe("0 so'm")
    expect(som(null)).toBe("0 so'm")
    expect(num(1234567)).toBe('1 234 567')
  })
})

describe('telefon', () => {
  it("+998 raqamini o'qiladigan ko'rinishga keltiradi", () => {
    expect(phone('+998901234567')).toBe('+998 90 123 45 67')
    expect(phone('noto‘g‘ri')).toBe('noto‘g‘ri')
  })
})

describe('variantlar', () => {
  const variants = [
    { color: 'Oq', size: 'S' },
    { color: 'Oq', size: 'M' },
    { color: "Ko'k", size: 'S' },
  ]
  it("rang va o'lchamlarni kiritilgan tartibda ajratadi", () => {
    expect(axes(variants)).toEqual({ colors: ['Oq', "Ko'k"], sizes: ['S', 'M'] })
  })
  it('variant nomini yozadi', () => {
    expect(variantLabel({ color: 'Oq', size: 'M' })).toBe('Oq · M')
    expect(variantLabel({ color: '', size: '' })).toBe('Yagona variant')
  })
  it('qoldiq holatini chegaraga qarab belgilaydi', () => {
    expect(variantState(0, 2)).toBe('out')
    expect(variantState(2, 2)).toBe('low')
    expect(variantState(3, 2)).toBe('ok')
  })
})

describe('matn yordamchilari', () => {
  it("bosh harflarda tinish belgilarini tashlab yuboradi", () => {
    expect(initials('Soat (klassik)')).toBe('SK')
    expect(initials("Ko'k ko'ylak")).toBe('KK')
    expect(initials('Krossovka')).toBe('K')
  })
  it("sanani o'zbekcha yozadi", () => {
    expect(longDate(new Date(2026, 9, 23))).toBe('23-oktyabr, 2026')
  })
})

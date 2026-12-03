/**
 * Identidade da Mawe Create.
 *
 * Logos oficiais em `public/brand/` (veja public/brand/LEIA-ME.md).
 * O sistema tenta cada caminho na ordem e usa o primeiro que existir; se
 * nenhum existir, mostra apenas o nome em texto — nunca uma logo substituta.
 */
export const BRAND = {
  agencyName: 'Mawe Create',
  /** Nome que aparece embaixo da logo, no menu. */
  productName: 'Central',
  /** Logo "mawe CREATE" em papel, com fundo transparente (marca nova, dez/2026). */
  logoHorizontal: ['public/brand/logo-horizontal.png'],
  /** Símbolo "ma/we" no oval, sobre o vinho (foto de perfil). */
  monogram: ['public/brand/monograma.png'],
} as const;

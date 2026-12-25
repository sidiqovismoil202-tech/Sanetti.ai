import type { ProductCategory, ProductSizes } from '../types';

export interface SeedProductInput {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  description: string;
  imageUrl: string;
  sizes: ProductSizes;
}

export const INITIAL_HERO_IMAGE = '/src/assets/images/hero_sanetti_menswear_1798195500117.jpg';

export const SEED_PRODUCTS: SeedProductInput[] = [
  {
    id: 'sanetti_oxford_oq',
    name: "Oq Oxford paxta ko'ylak",
    category: 'koylak',
    price: 340_000,
    description:
      "100% sifatli zich Oxford paxtadan tikilgan klassik erkaklar ko'ylagi. Kundalik ish va rasmiy uchrashuvlar uchun juda qulay, nafas oluvchi mato va toza yoqa shakli.",
    imageUrl: '/src/assets/images/shirt_oxford_white_1798195499042.jpg',
    sizes: { S: 4, M: 8, L: 6, XL: 5, XXL: 0 },
  },
  {
    id: 'sanetti_poplin_kulrang_kok',
    name: "Moviy poplin ko'ylak",
    category: 'koylak',
    price: 365_000,
    description:
      "Silliq va yengil poplin matoli slim-fit erkaklar ko'ylagi. Dazmolga chidamli, tana shakliga chiroyli o'tiradi va har qanday klassik shim bilan mos tushadi.",
    imageUrl: '/src/assets/images/shirt_poplin_slate_1798195500320.jpg',
    sizes: { S: 3, M: 7, L: 5, XL: 2, XXL: 3 },
  },
  {
    id: 'sanetti_zigir_qora',
    name: "Qora paxta-zig'ir ko'ylak",
    category: 'koylak',
    price: 390_000,
    description:
      "Zamonaviy erkin bichimdagi qora ko'ylak. Tabiiy paxta va zig'ir aralashmasi issiq kunlarda ham salqinlik beradi, matosi chidamli va rangini yo'qotmaydi.",
    imageUrl: '/src/assets/images/shirt_linen_obsidian_1798195500290.jpg',
    sizes: { S: 0, M: 6, L: 7, XL: 4, XXL: 2 },
  },
  {
    id: 'sanetti_bluzon_qora',
    name: 'Qora minimalist bluzon kurtka',
    category: 'kurtka',
    price: 780_000,
    description:
      "Kuz va bahor mavsumi uchun zich suv o'tkazmaydigan tvil matodan ishlangan qora kurtka. Sifatli metall zamok, yumshoq ichki astar va toza tikuvlar bilan ajralib turadi.",
    imageUrl: '/src/assets/images/jacket_blouson_black_1798195500962.jpg',
    sizes: { S: 2, M: 5, L: 6, XL: 4, XXL: 1 },
  },
  {
    id: 'sanetti_field_tosh',
    name: 'Tosh rangli tvil kurtka',
    category: 'kurtka',
    price: 840_000,
    description:
      "Zamonaviy shahar uslubidagi tuzilgan yelka chiziqli kurtka. Shamoldan himoya qiluvchi qalin mato, chuqur yon cho'ntaklar va minimalistik dizayn.",
    imageUrl: '/src/assets/images/jacket_field_stone_1798195500102.jpg',
    sizes: { S: 2, M: 4, L: 3, XL: 3, XXL: 0 },
  },
];

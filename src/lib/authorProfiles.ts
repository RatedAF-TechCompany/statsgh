export type AuthorProfile = {
  slug: string;
  display_name: string;
  role: string;
  kind: "person";
  bio: string;
  image?: string;
  linkedin?: string;
  expertise: string[];
  byline_aliases: string[];
  hideEmptyStories?: boolean;
};

export const AUTHORS: Record<string, AuthorProfile> = {
  "hawa-kokonu": {
    slug: "hawa-kokonu",
    image: "/images/authors/hawa-kokonu.jpg",
    display_name: "Hawa Kokonu",
    role: "Chief Editor",
    kind: "person",
    bio: "Hawa Kokonu is StatsGH's Chief Editor. She is studying for a BSc in Agribusiness at the University of Energy and Natural Resources (UENR). She has served as Financial Secretary of the UENR Student Representative Council and of the Agripreneur Newsletter, and as Deputy Chief of Staff of the local NUGS.\n\nShe brings strong record-keeping, organisation and communication skills to the newsroom. She makes sure stories are accurate, clear and published on time.",
    expertise: [],
    byline_aliases: [],
    hideEmptyStories: true,
  },
  "zebrilla-najib": {
    slug: "zebrilla-najib",
    // image: "/images/authors/zebrilla-najib.jpg", // uncomment once avatar photo is added to public/images/authors/
    display_name: "Zebrilla Najib",
    role: "Founder and Research Editor",
    kind: "person",
    linkedin: "https://www.linkedin.com/in/zebrillanajib/",
    bio: "Zebrilla Najib founded StatsGH, the Ghana data-journalism publication, where he is Research Editor and sets its editorial direction. He also founded GhanaCrimes and TheCryptoGhana. He brings an evidence-based approach to StatsGH, checking that figures match their sources, that methods are sound and that findings are stated plainly.\n\nHe is a registered Reporting Sonographer with more than nine years of clinical and research experience in Ghana, Sweden and the UK, including NHS work and an NIH-funded study at the University of Ghana. He holds a BSc in Diagnostic Medical Sonography from KNUST and is studying for an MBE at Karolinska Institutet.",
    expertise: [],
    byline_aliases: [],
  },
};

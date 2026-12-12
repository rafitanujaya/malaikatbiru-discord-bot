import type {
  TicketAction,
  TicketCategory,
  TicketStatus,
} from '../schemas/ticket.schema.js';

type TicketCategoryDisplay = {
  readonly label: string;
  readonly description: string;
  readonly shortDescription: string;
  readonly emoji: string;
};

export const TICKET_CATEGORY_DISPLAY = {
  general_support: {
    label: 'Bantuan Umum',
    description:
      'Bantuan terkait komunitas, server Discord, dan layanan Malaikat Biru.',
    shortDescription: 'Dapatkan bantuan dari tim kami.',
    emoji: '🎧',
  },
  member_report: {
    label: 'Laporan Anggota',
    description:
      'Laporkan pelanggaran peraturan atau perilaku anggota komunitas.',
    shortDescription: 'Laporkan pelanggaran anggota.',
    emoji: '🚩',
  },
  moderation_appeal: {
    label: 'Banding Moderasi',
    description:
      'Ajukan peninjauan kembali terhadap tindakan moderasi yang kamu terima.',
    shortDescription: 'Ajukan banding atas tindakan moderasi.',
    emoji: '🛡️',
  },
  bug_report: {
    label: 'Laporan Bug',
    description:
      'Laporkan kesalahan atau kendala teknis pada Aoi dan platform Malaikat Biru.',
    shortDescription: 'Laporkan kendala teknis atau bug.',
    emoji: '🐛',
  },
  feedback: {
    label: 'Kritik & Saran',
    description: 'Sampaikan masukan dan ide untuk pengembangan Malaikat Biru.',
    shortDescription: 'Bantu kami mengembangkan Malaikat Biru.',
    emoji: '💡',
  },
} as const satisfies Record<TicketCategory, TicketCategoryDisplay>;

export const TICKET_STATUS_LABELS = {
  open: 'Terbuka',
  closed: 'Ditutup',
} as const satisfies Record<TicketStatus, string>;

export const TICKET_STATUS_COLORS = {
  open: 0x60a5fa,
  closed: 0x64748b,
} as const satisfies Record<TicketStatus, number>;

export const TICKET_ACTION_LABELS = {
  claim: 'Ambil Tiket',
  unclaim: 'Lepaskan Tiket',
  close: 'Tutup Tiket',
} as const satisfies Record<TicketAction, string>;

export const TICKET_BRANDING = {
  AUTHOR: 'MALAIKAT BIRU COMMUNITY',
  PANEL_TITLE: '✦ Support Center',
  FOOTER: 'Aoi • Malaikat Biru Support System',
  PRIMARY_COLOR: 0x60a5fa,
} as const;
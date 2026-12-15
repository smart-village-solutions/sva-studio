/** Texts of the voucher page under App › Module (#2191); see the German resources. */
export const appConfigurationVouchersENResources = {
  title: 'Vouchers',
  titleReadOnly: 'View vouchers',
  description: 'Sets how the tiles of the voucher start page look and which vouchers their list shows.',
  readOnly:
    'You can view these settings but not change them. You lack the right “Edit voucher start page”.',
  unreadable:
    'The file “voucherHome” holds no list of tiles and is not supported. The SVS team checks it in the Mainserver.',
  empty: 'The voucher start page shows no tiles. The SVS team adds tiles in the Mainserver.',
  conflictTitle: 'The voucher tiles have been changed elsewhere in the meantime',
  tiles: 'Voucher tiles',
  tileFallback: 'Tile {{n}}',
  cardDescription: 'A tile on the voucher start page and the voucher list it opens.',
  otherTarget: {
    title: 'This tile does not open a voucher list',
    text: 'It can only be viewed here. The SVS team maintains it in the Mainserver.',
  },
  image: {
    change: 'Change image',
    choose: 'Choose image',
    none: 'No image',
  },
  fields: {
    tile: {
      label: 'Tile image',
      help: 'Shown only if the tile has no icon.',
      icon: 'This tile shows an icon, the image is not used.',
    },
    accessibilityLabel: {
      label: 'Screen reader text',
      help: 'Read out by screen readers for the tile. Required as soon as you change anything on this tile.',
      personalization: 'A change resets the personal arrangement of this tile in the app.',
    },
    title: {
      label: 'Title of the voucher list',
      help: 'Shown in the header of the list the tile opens.',
      missing: 'Without a value the header stays empty.',
    },
    headerImage: {
      label: 'Image of the voucher start page (optional)',
      help: 'Appears at the top of the voucher start page after someone signed in via “Sign in” in the list of this tile. It is not shown in the list itself.',
    },
    showFilter: {
      label: 'Show category selection above the list',
      help: 'A selection above the list lets people filter vouchers by category.',
      missing: 'Without a value: the selection is shown.',
      fixedCategory:
        'The list is fixed to one category. From app 4.3.0 on, the app then hides the selection.',
    },
    limit: {
      label: 'Maximum number of vouchers shown',
      help: 'The list shows at most this many vouchers. Others do not appear.',
      missing: 'The list shows all vouchers.',
      placeholder: 'all',
    },
    order: {
      label: 'Sort order',
      missing: 'Without a value: newest first.',
      null: 'The file holds no value (null).',
      nullInline: 'no value (null)',
      choose: 'Please choose',
      custom: 'Custom sort order ({{value}})',
      options: {
        createdAt_DESC: 'Newest first',
        createdAt_ASC: 'Oldest first',
        title_ASC: 'Title A–Z',
        title_DESC: 'Title Z–A',
        updatedAt_DESC: 'Last changed first',
      },
    },
  },
  more: {
    label: 'Further details from the file',
    opens: 'Opens: {{target}}',
    voucherList: 'voucher list',
    fixedCategory: 'Fixed category: {{id}}',
    categories: 'Categories stored: {{count}}',
    kept: 'These details are kept when saving and cannot be changed here.',
  },
  conflict: {
    list: 'Voucher tiles',
    listValue: 'tiles: {{count}}',
    listMine: 'changed tiles: {{count}}',
    listCurrent: 'tiles: {{count}}, changed since',
    listHelp:
      'The tiles were changed in the Mainserver and cannot be matched one by one. Take the Mainserver state and edit the tiles again afterwards.',
    key: '{{tile}}: {{field}}',
  },
  errors: {
    labelRequired: 'Please enter a screen reader text.',
    reloadAfterChange: 'This value no longer fits the Mainserver state. Please reload the page.',
  },
};

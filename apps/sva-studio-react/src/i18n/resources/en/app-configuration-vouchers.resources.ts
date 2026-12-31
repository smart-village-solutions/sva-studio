/** Texts of the voucher page under App › Module (#2191); see the German resources. */
export const appConfigurationVouchersENResources = {
  title: 'Vouchers',
  titleReadOnly: 'View vouchers',
  description: 'Sets which tiles the voucher start page of the app shows and what they open.',
  readOnly:
    'You can view these settings but not change them. You lack the right “Edit voucher start page”.',
  unreadable:
    'The file “voucherHome” holds no list of tiles and is not supported. The SVS team checks it in the Mainserver.',
  empty: {
    title: 'Tiles on the voucher start page',
    description: 'Each tile opens a voucher list. The order is the one in the app.',
    text: 'There are no tiles for this app version yet. The voucher start page then only shows the text and the sign-in. The SVS team sets up tiles.',
  },
  conflictTitle: 'The voucher tiles have been changed elsewhere in the meantime',
  tiles: 'Voucher tiles',
  tileFallback: 'Tile {{n}}',
  position: 'Tile {{n}} of {{total}} in the app.',
  opensList: 'Opens a voucher list.',
  otherTarget: {
    title: 'This tile does not open a voucher list',
    text: 'In the app it leads to “{{target}}”. The Studio only shows such tiles. They stay unchanged when saving.',
    routes: { Map: 'Map' },
  },
  image: {
    change: 'Change image',
    choose: 'Choose image',
    none: 'No image selected',
  },
  fields: {
    tile: {
      label: 'Tile image',
      icon: 'This tile shows an icon, the image is not used.',
    },
    accessibilityLabel: {
      label: 'Screen reader text',
      help: 'Describes the tile for people who cannot see the image. Required.',
      personalization:
        'If the personal arrangement is active in the app, a change resets the arrangement of this tile.',
    },
    title: {
      label: 'Title of the voucher list',
      help: 'Shown at the top of the list the tile opens. At most 200 characters.',
    },
    headerImage: {
      label: 'Image of the voucher start page (optional)',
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
      help: 'The list shows at most this many vouchers. Others do not appear. At most 50.',
      unit: 'vouchers',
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
    labelUnreadable:
      'The screen reader text in the file is unreadable. This tile can only be changed once the SVS team corrects it in the Mainserver.',
    reloadAfterChange: 'This value no longer fits the Mainserver state. Please reload the page.',
  },
};

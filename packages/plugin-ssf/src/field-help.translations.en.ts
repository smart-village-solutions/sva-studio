export const fieldHelpEn = {
  open: 'Help on {{topic}}',
  close: 'Close',
  hints: {
    verificationRequired:
      'Records whether translations should be reviewed. A review is requested separately.',
    recoveryMode:
      'Applies to the former recovery procedure. With current organisation keys, this setting does not affect how access is granted.',
    legalBasis:
      'Choose whether guests are asked for consent or informed of the statutory basis for recording.',
    signature: 'Choose whether guests may or must sign when agreeing to a recording.',
    idCheck:
      'With Required, staff must confirm that they checked the guest’s identity before the first recording.',
    timestamp:
      'Enter the HTTPS address of the service that certifies the time of recording evidence.',
    alternativeText:
      'Briefly describe what the image conveys, such as the name of the organisation it represents.',
    staffLocale:
      'Language used on the staff side in SSF. The same language cannot also be offered as a guest language.',
    installationLocale:
      'Language of the public content edited here, including the start and sign-in pages.',
    guestOffer:
      'Preview the template to read its texts. Select and save the language to offer it to guests.',
    nativeName: 'How guests recognise their language, for example “العربية”.',
    staffName: 'How staff find the same language, for example “Arabic”.',
    placeholder: 'A prompt shown in the empty answer box, such as “What was missing?”.',
    minLabel: 'Text at the low end of the scale, such as “very difficult”.',
    maxLabel: 'Text at the high end of the scale, such as “very easy”.',
    legalVersion: 'Identify the version of the original text to which the translations refer.',
    inheritance: 'System default shows the shared value. A tenant value applies to this office.',
    scope:
      'Installation holds the public content. The tenant template provides defaults for offices.',
    keyVersions: 'Use the version and fingerprint to identify the key file for a recording.',
    transfer:
      'The recipient needs an active personal key. Have the matching private organisation key file ready.',
  },
  details: {
    idCheck:
      'Off skips the check. With Optional, staff can confirm that they checked ID. With Required, staff can request the first recording only after confirming the check. The staff member checks the ID.',
    passphrase:
      'File export and import are off by default. When allowed, staff can save the file locally and import it again when needed. On a shared device, make sure no copy is left behind. The file contains neither private keys nor recordings.',
    legal:
      'The initial recording prompt appears on the first request. The resume prompt appears when a stopped recording is requested again. The legal text groups hold explanations, accept and decline labels and status messages. Mode 2 concerns documentation recordings. Mode 3 stores the text for quality sessions. Saving this text does not start a quality session.',
    verificationRequired:
      'An authorised person requests a review for a specific recording in SSF. This setting does not assign a reviewer or block recording. Review eligibility depends on the person’s permissions and competence languages. Checking ID before recording is a separate setting.',
    recoveryMode:
      'In the former procedure, Standard required a key share from one custodian. Enhanced required shares from two custodians. Today, use the recording access transfer page to grant access to selected recordings. You need the private organisation key for the matching version.',
    signature:
      'Off skips signature collection. With Optional, the guest may continue without signing. With Required, the guest must sign or explicitly indicate that they cannot sign. SSF records that exception.',
    inheritance:
      'Editing a default and saving it creates a value for this office. Choose Use system default and save to follow the template again. Resetting a logo or icon restores its image address and alternative text together.',
    scope:
      'Edit the start page, sign-in page and legal links in the Installation tab under Default content. Staff and guest texts belong in the tenant template. Set the associated languages and recording rules under Default configuration.',
    keyVersions:
      'Prepared means activation is pending. An active key protects new recordings. After replacement, keep the old private file for access transfers involving older recordings. The fingerprint lets you compare keys.',
    transfer:
      'The selection is grouped by organisation key version. Check the recipient, reason and recordings for each group before granting access. Prepare an expired group again. If the result is unclear after confirmation, retry that same confirmed submission.',
  },
} as const;

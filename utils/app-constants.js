const PREFIX = 'at';

const CID = {
  TYPE_SELECT:        `${PREFIX}:type_sel`,
  ACCEPT:             (id) => `${PREFIX}:accept:${id}`,
  DENY:               (id) => `${PREFIX}:deny:${id}`,
  REQUEST_INFO:       (id) => `${PREFIX}:req_info:${id}`,
  CREATE_TICKET:      (id) => `${PREFIX}:create_ticket:${id}`,
  VIEW_HISTORY:       (id) => `${PREFIX}:history:${id}`,
  AI_ANALYSIS:        (id) => `${PREFIX}:ai_analysis:${id}`,
  STAGE_SELECT:       (id) => `${PREFIX}:stage:${id}`,
  CONFIRM_SUBMIT:     (id) => `${PREFIX}:confirm_submit:${id}`,
  CANCEL_SUBMIT:      (id) => `${PREFIX}:cancel_submit:${id}`,
  MODAL_ACCEPT:       (id) => `${PREFIX}:m_accept:${id}`,
  MODAL_DENY:         (id) => `${PREFIX}:m_deny:${id}`,
  MODAL_REQUEST_INFO: (id) => `${PREFIX}:m_req_info:${id}`,
};

const BUILT_IN_STAGES = [
  'Submitted', 'Under Review', 'First Review Passed',
  'Second Review Passed', 'Awaiting Decision', 'Accepted', 'Denied',
];

const COLORS = {
  PRIMARY:  0x5865F2,
  SUCCESS:  0x57F287,
  DANGER:   0xED4245,
  WARNING:  0xFEE75C,
  NEUTRAL:  0x99AAB5,
  AI:       0x9B59B6,
};

module.exports = { PREFIX, CID, BUILT_IN_STAGES, COLORS };

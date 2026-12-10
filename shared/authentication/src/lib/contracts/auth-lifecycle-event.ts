export type AuthLifecycleEvent =
  | {
      readonly type: 'TOKEN_RENEWAL_STARTED';
    }
  | {
      readonly type: 'TOKEN_RENEWED';
    }
  | {
      readonly type: 'TOKEN_RENEWAL_FAILED';
    }
  | {
      readonly type: 'ACCESS_TOKEN_EXPIRED';
    }
  | {
      readonly type: 'SESSION_EXPIRED';
    };

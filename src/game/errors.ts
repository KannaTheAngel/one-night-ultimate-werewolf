export type GameRuleErrorCode =
  | 'WRONG_PHASE'
  | 'INVALID_SEAT'
  | 'INVALID_VOTE_TARGET'
  | 'SELF_VOTE'
  | 'ALREADY_VOTED'

/** 引擎只在操作符合规则时推进状态，其余情况抛出带错误码的规则错误。 */
export class GameRuleError extends Error {
  readonly code: GameRuleErrorCode

  constructor(code: GameRuleErrorCode, message: string) {
    super(message)
    this.name = 'GameRuleError'
    this.code = code
  }
}

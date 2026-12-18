export class NotPlayerTurnError extends Error {
  constructor(playerId: string) {
    super(`Not this player's turn: ${playerId}`);
    this.name = 'NotPlayerTurnError';
  }
}

export class InvalidTokenSelectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTokenSelectionError';
  }
}

export class InsufficientBankTokensError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientBankTokensError';
  }
}

export class PendingDiscardError extends Error {
  constructor() {
    super('A token discard is pending and must be resolved first');
    this.name = 'PendingDiscardError';
  }
}

export class InvalidDiscardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidDiscardError';
  }
}

export class CardNotFoundError extends Error {
  constructor(cardId: string) {
    super(`Card not available to this player: ${cardId}`);
    this.name = 'CardNotFoundError';
  }
}

export class InsufficientFundsError extends Error {
  constructor(cardId: string) {
    super(`Cannot afford card: ${cardId}`);
    this.name = 'InsufficientFundsError';
  }
}

export class ReservationLimitError extends Error {
  constructor() {
    super('Cannot reserve more than 3 cards');
    this.name = 'ReservationLimitError';
  }
}

export class DeckEmptyError extends Error {
  constructor(level: number) {
    super(`No cards left in the level ${level} deck`);
    this.name = 'DeckEmptyError';
  }
}

export class NobleNotQualifiedError extends Error {
  constructor(nobleId: string) {
    super(`Player does not qualify for noble: ${nobleId}`);
    this.name = 'NobleNotQualifiedError';
  }
}

export class GameNotFoundError extends Error {
  constructor(code: string) {
    super(`No active game for room: ${code}`);
    this.name = 'GameNotFoundError';
  }
}

export class GameFinishedError extends Error {
  constructor() {
    super('The game has already finished');
    this.name = 'GameFinishedError';
  }
}

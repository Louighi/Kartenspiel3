const { handlePlay, dealNewHandCards, updateGameState, endRound } = require('./server');

// server.test.js
jest.mock('socket.io', () => {
    return {
        to: jest.fn().mockReturnThis(),
        emit: jest.fn()
    };
});


let games;

beforeEach(() => {
    games = {
        'game1': {
            players: [
                { id: 'player1', hand: [], sammelstapel: [], points: 0 },
                { id: 'player2', hand: [], sammelstapel: [], points: 0 }
            ],
            deck: [
                { suit: 'H', value: '2' }, { suit: 'H', value: '3' }, { suit: 'H', value: '4' }, { suit: 'H', value: '5' },
                { suit: 'H', value: '6' }, { suit: 'H', value: '7' }, { suit: 'H', value: '8' }, { suit: 'H', value: '9' }
            ],
            middleCards: [],
            currentPlayerIndex: 0,
            lastCollectorIndex: null,
            id: 'game1'
        }
    };
});

test('dealNewHandCards should deal 4 cards to each player', () => {
    const game = games['game1'];
    dealNewHandCards(game);
    expect(game.players[0].hand.length).toBe(4);
    expect(game.players[1].hand.length).toBe(4);
    expect(game.deck.length).toBe(0);
});

test('updateGameState should emit gameStateUpdate event', () => {
    const game = games['game1'];
    updateGameState('game1');
    expect(require('socket.io').to).toHaveBeenCalledWith('player1');
    expect(require('socket.io').to).toHaveBeenCalledWith('player2');
    expect(require('socket.io').emit).toHaveBeenCalledWith('gameStateUpdate', expect.any(Object));
});

test('endRound should calculate points and emit gameEnded event', () => {
    const game = games['game1'];
    game.middleCards = [{ suit: 'C', value: '2' }];
    game.lastCollectorIndex = 0;
    endRound(game);
    expect(game.players[0].sammelstapel.length).toBe(1);
    expect(game.players[0].points).toBe(1); // Kreuz 2
    expect(require('socket.io').to).toHaveBeenCalledWith('game1');
    expect(require('socket.io').emit).toHaveBeenCalledWith('gameEnded', expect.any(Object));
});

test('handlePlay should handle playing a card and collecting cards', () => {
    const game = games['game1'];
    const player = game.players[0];
    player.hand = [{ suit: 'H', value: '2' }];
    game.middleCards = [{ suit: 'H', value: '3' }];
    handlePlay(game, player, { suit: 'H', value: '2' }, [{ suit: 'H', value: '3' }]);
    expect(player.hand.length).toBe(0);
    expect(player.sammelstapel.length).toBe(2);
    expect(game.middleCards.length).toBe(0);
    expect(require('socket.io').to).toHaveBeenCalledWith('game1');
    expect(require('socket.io').emit).toHaveBeenCalledWith('cardsCollected', expect.any(Object));
});
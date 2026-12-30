const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const port = 3000;

let games = {};

app.use(express.static(__dirname));

io.on('connection', (socket) => {
    console.log('Ein Spieler hat sich verbunden: ' + socket.id);

    socket.on('joinGame', (data) => {
        let gameId = data.gameId;
        let playerName = data.playerName;
        let playerCount = data.playerCount || 2;

        if (!games[gameId]) {
            games[gameId] = {
                players: [],
                deck: [],
                middleCards: [],
                currentPlayerIndex: 0,
                lastCollectorIndex: null,
                requiredPlayerCount: playerCount,
                id: gameId
            };
        }

        let game = games[gameId];

        game.players.push({
            id: socket.id,
            name: playerName,
            hand: [],
            sammelstapel: [],
            collectedClubs: 0,
            points: 0
        });

        socket.join(gameId);

        io.to(gameId).emit('waitingForPlayers', {
            message: `Warte auf weitere Spieler (${game.players.length}/${game.requiredPlayerCount})...`
        });

        if (game.players.length === game.requiredPlayerCount) {
            initializeGame(gameId);
        }
    });

    socket.on('playCard', (data) => {
        let gameId = data.gameId;
        let game = games[gameId];
        let player = game.players.find(p => p.id === socket.id);

        if (game.players[game.currentPlayerIndex].id !== socket.id) {
            return;
        }

        handlePlay(game, player, data.card, data.selectedCombination);
    });

    socket.on('disconnect', () => {
        console.log('Ein Spieler hat die Verbindung getrennt: ' + socket.id);
        for (let gameId in games) {
            let game = games[gameId];
            game.players = game.players.filter(player => player.id !== socket.id);

            if (game.players.length === 0) {
                delete games[gameId];
            } else {
                io.to(gameId).emit('playerDisconnected', { id: socket.id });
            }
        }
    });
});

http.listen(port, () => {
    console.log('Server läuft auf Port ' + port);
});

function initializeGame(gameId) {
    let game = games[gameId];

    if (!game.deck || game.deck.length === 0) {
        game.deck = createDeck();
        shuffle(game.deck);
    }

    for (let player of game.players) {
        player.hand = [];
        player.collectedClubs = 0;
    }

    game.middleCards = [];
    for (let i = 0; i < 4 && game.deck.length > 0; i++) {
        game.middleCards.push(game.deck.pop());
    }

    handleInitialJacks(game);

    dealNewHandCards(game);

    game.currentPlayerIndex = 0;
    game.lastCollectorIndex = null;

    io.to(gameId).emit('gameStarted', {
        players: game.players.map(p => ({ id: p.id, name: p.name })),
        middleCards: game.middleCards
    });

    updateGameState(gameId);
}

function handleInitialJacks(game) {
    let jacksInMiddle = game.middleCards.filter(card => card.value === 'J');

    if (jacksInMiddle.length > 0) {
        let firstJackIndex = game.middleCards.findIndex(card => card.value === 'J');
        let firstJack = game.middleCards.splice(firstJackIndex, 1)[0];
        game.deck.push(firstJack);

        for (let i = game.middleCards.length - 1; i >= 0; i--) {
            if (game.middleCards[i].value === 'J') {
                let jack = game.middleCards.splice(i, 1)[0];
                let randomIndex = Math.floor(Math.random() * game.deck.length);
                game.deck.splice(randomIndex, 0, jack);
            }
        }
    }
}

function createDeck() {
    const suits = ['C', 'D', 'H', 'S'];
    const values = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

    let deck = [];
    for (let suit of suits) {
        for (let value of values) {
            deck.push({
                suit: suit,
                value: value,
                image: `assets/card_images/${value}${suit}.jpg`
            });
        }
    }
    return deck;
}

function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function dealNewHandCards(game) {
    let cardsDealt = false;

    // Verteile Karten, falls das Deck nicht leer ist
    for (let i = 0; i < 4; i++) {
        for (let player of game.players) {
            if (game.deck.length > 0) {
                player.hand.push(game.deck.pop());
                cardsDealt = true; // Es wurden Karten ausgeteilt
            }
        }
    }

    // Prüfen, ob Spieler keine Karten mehr haben
    if (!cardsDealt && game.players.every(player => player.hand.length === 0)) {
        console.log('Keine Karten mehr auf der Hand und im Deck vorhanden.');
        endGame(game);
        return;
    }

    // Spielzustand aktualisieren, falls Karten ausgeteilt wurden
    if (cardsDealt) {
        updateGameState(game.id);
    }
}


function handlePlay(game, player, playedCard, selectedCombination) {
    let cardIndex = player.hand.findIndex(card => card.suit === playedCard.suit && card.value === playedCard.value);
    if (cardIndex === -1) return;
    let card = player.hand.splice(cardIndex, 1)[0];

    let collectedCards = [];

    if (card.value === 'J') {
        collectedCards = game.middleCards.filter(c => ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'].includes(c.value));
        if (collectedCards.length > 0) {
            game.middleCards = game.middleCards.filter(c => !collectedCards.includes(c));
        } else {
            game.middleCards.push(card);
            nextTurn(game);
            updateGameState(game.id);
            return;
        }
    } else if (card.value === 'Q' || card.value === 'K') {
        let match = game.middleCards.find(c => c.value === card.value);
        if (match) {
            collectedCards.push(match);
            game.middleCards = game.middleCards.filter(c => c !== match);
        } else {
            game.middleCards.push(card);
            nextTurn(game);
            updateGameState(game.id);
            return;
        }
    } else {
        let handCardValue = getCardNumericValue(card);
        let combinationSum = selectedCombination.reduce((acc, c) => acc + getCardNumericValue(c), 0);

        if (combinationSum === 11 - handCardValue) {
            collectedCards = selectedCombination;
            game.middleCards = game.middleCards.filter(c => !selectedCombination.some(sc => sc.suit === c.suit && sc.value === c.value));
        } else {
            game.middleCards.push(card);
            nextTurn(game);
            updateGameState(game.id);
            return;
        }
    }

    if (collectedCards.length > 0) {
        io.to(game.id).emit('cardsCollected', {
            cards: [card, ...collectedCards]
        });
    }

    player.sammelstapel.push(card, ...collectedCards);
    game.lastCollectorIndex = game.players.indexOf(player);

    // Karten neu austeilen, wenn alle Spieler keine Karten haben
    if (game.players.every(p => p.hand.length === 0)) {
        if (game.deck.length > 0) {
            dealNewHandCards(game);
        } else {
            endGame(game);
            return;
        }
    }

    nextTurn(game);
    updateGameState(game.id);
}

function getCardNumericValue(card) {
    if (card.value === 'A') return 1;
    if (['J', 'Q', 'K'].includes(card.value)) return 0;
    return parseInt(card.value);
}

function updateGameState(gameId) {
    let game = games[gameId];

    game.players.forEach(player => {
        let playerData = {
            players: game.players.map(p => ({
                id: p.id,
                name: p.name,
                hand: p.id === player.id ? p.hand : p.hand.map(card => ({ ...card, image: 'assets/card_images/Gray_back.jpg' })),
                sammelstapel: p.sammelstapel,
                points: p.points
            })),
            middleCards: game.middleCards,
            currentPlayerId: game.players[game.currentPlayerIndex].id,
            deckCount: game.deck.length
        };
        io.to(player.id).emit('gameStateUpdate', playerData);
    });
}

function nextTurn(game) {
    game.currentPlayerIndex = (game.currentPlayerIndex + 1) % game.players.length;
}

function endGame(game) {
    if (game.lastCollectorIndex !== null) {
        let lastCollector = game.players[game.lastCollectorIndex];
        lastCollector.sammelstapel.push(...game.middleCards);
        game.middleCards = [];
    }

    io.to(game.id).emit('gameEnded', {
        players: game.players.map(p => ({ id: p.id, name: p.name, points: p.points })),
        message: 'Das Spiel ist beendet. Keine Karten mehr im Deck.'
    });
}

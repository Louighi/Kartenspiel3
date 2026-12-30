const socket = io();

let gameId = 'default';
let playerName;
let playerCount = 2; // Standardwert
let myPlayerId;
let gameData;
let selectedHandCard = null;
let selectedMiddleCards = [];

document.getElementById('setup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    playerName = document.getElementById('playerName').value;
    playerCount = parseInt(document.getElementById('playerCount').value);

    socket.emit('joinGame', { gameId, playerName, playerCount });

    document.getElementById('setup-container').style.display = 'none';
    document.getElementById('game-container').style.display = 'block';
});

socket.on('connect', () => {
    myPlayerId = socket.id;
});

socket.on('gameStarted', (data) => {
    gameData = data;
    showBottomCard();
    updateGameState();
});

socket.on('gameStateUpdate', (data) => {
    gameData = data;
    updateGameState();
});

socket.on('roundEnded', (data) => {
    alert("Runde beendet! Punktestand wurde aktualisiert.");
    updateGameState();
});

// Neues Event, um nach dem Rundenende neue Karten an Spieler zu verteilen
socket.on('dealNewCards', (data) => {
    gameData.players.forEach((player, index) => {
        player.hand = data.newHands[index]; // Spielerhand aktualisieren
    });
    updateGameState();
});

function updateGameState() {
    renderPlayerHand();
    renderMiddleCards();
    renderOpponentHands();
    renderScoreboard();
    renderSammelstapel();
    renderDeckIndicator();
}

function renderPlayerHand() {
    const handContainer = document.querySelector('.hand');
    handContainer.innerHTML = '';

    let player = gameData.players.find(p => p.id === myPlayerId);

    player.hand.forEach(card => {
        let cardElement = document.createElement('div');
        cardElement.classList.add('card');
        cardElement.style.backgroundImage = `url(${card.image})`;

        if (selectedHandCard && card.suit === selectedHandCard.suit && card.value === selectedHandCard.value) {
            cardElement.classList.add('highlight');
        }

        cardElement.addEventListener('click', () => onHandCardClick(card, cardElement));
        handContainer.appendChild(cardElement);
    });
}

function renderMiddleCards() {
    const middleContainer = document.querySelector('.middle');
    middleContainer.innerHTML = '';

    gameData.middleCards.forEach(card => {
        let cardElement = document.createElement('div');
        cardElement.classList.add('card');
        cardElement.style.backgroundImage = `url(${card.image})`;

        if (selectedMiddleCards.some(c => c.suit === card.suit && c.value === card.value)) {
            cardElement.classList.add('highlight');
        }

        cardElement.addEventListener('click', () => onMiddleCardClick(card, cardElement));
        middleContainer.appendChild(cardElement);
    });
}

function renderOpponentHands() {
    const opponentsContainer = document.querySelector('.opponent-hands');
    opponentsContainer.innerHTML = '';

    gameData.players.forEach(player => {
        if (player.id !== myPlayerId) {
            let opponentDiv = document.createElement('div');
            opponentDiv.classList.add('opponent-hand');
            let nameDiv = document.createElement('div');
            nameDiv.textContent = player.name;
            opponentDiv.appendChild(nameDiv);

            for (let i = 0; i < player.hand.length; i++) {
                let cardElement = document.createElement('div');
                cardElement.classList.add('card');
                cardElement.style.backgroundImage = `url(assets/card_images/Gray_back.jpg)`;
                opponentDiv.appendChild(cardElement);
            }

            opponentsContainer.appendChild(opponentDiv);
        }
    });
}

function renderScoreboard() {
    const scoreboard = document.querySelector('.scoreboard');
    scoreboard.innerHTML = '<h2>Punktestand</h2>';

    gameData.players.forEach(player => {
        let playerDiv = document.createElement('div');
        let currentPlayerIndicator = (gameData.currentPlayerId === player.id) ? ' (am Zug)' : '';
        playerDiv.textContent = `${player.name}${currentPlayerIndicator}: ${player.points} Punkte`;
        scoreboard.appendChild(playerDiv);
    });
}

function renderDeck() {
    const deckContainer = document.querySelector('.deck');
    deckContainer.innerHTML = '';

    if (gameData.deckCount > 0) {
        let deckCard = document.createElement('div');
        deckCard.classList.add('card', 'deck-card');
        deckContainer.appendChild(deckCard);
    }
}

function renderSammelstapel() {
    const sammelstapelContainer = document.querySelector('.sammelstapel');
    sammelstapelContainer.innerHTML = '';

    let player = gameData.players.find(p => p.id === myPlayerId);

    if (player.sammelstapel.length > 0) {
        let sammelstapelCard = document.createElement('div');
        sammelstapelCard.classList.add('card', 'sammelstapel-card');
        sammelstapelContainer.appendChild(sammelstapelCard);
    }
}

function onHandCardClick(card, cardElement) {
    if (gameData.currentPlayerId !== myPlayerId) {
        alert("Du bist nicht am Zug!");
        return;
    }

    if (selectedHandCard && selectedHandCard.suit === card.suit && selectedHandCard.value === card.value) {
        // Deselektieren
        selectedHandCard = null;
        selectedMiddleCards = [];
    } else {
        // Neue Karte auswählen
        selectedHandCard = card;
        selectedMiddleCards = [];
    }

    updateGameState();
}

function onMiddleCardClick(card, cardElement) {
    if (!selectedHandCard) {
        alert("Bitte wähle zuerst eine Karte aus deiner Hand aus.");
        return;
    }

    // Überprüfen, ob die Karte bereits ausgewählt ist
    let index = selectedMiddleCards.findIndex(c => c.suit === card.suit && c.value === card.value);
    if (index !== -1) {
        // Karte abwählen
        selectedMiddleCards.splice(index, 1);
    } else {
        // Karte auswählen
        selectedMiddleCards.push(card);
    }

    updateGameState();
}

// Event Listener für den "Karten aufnehmen" Button
document.getElementById('collect-button').addEventListener('click', () => {
    if (!selectedHandCard) {
        alert("Bitte wähle eine Karte aus deiner Hand aus.");
        return;
    }
    // Spielzug ausführen
    sendPlayToServer(selectedHandCard, selectedMiddleCards);
});

function sendPlayToServer(selectedCard, selectedCombination) {
    socket.emit('playCard', {
        gameId,
        card: selectedCard,
        selectedCombination
    });

    // Auswahl zurücksetzen
    selectedHandCard = null;
    selectedMiddleCards = [];
    updateGameState();
}

function showCollectedCards(cards) {
    const collectedContainer = document.createElement('div');
    collectedContainer.classList.add('collected-cards');

    cards.forEach(card => {
        let cardElement = document.createElement('div');
        cardElement.classList.add('card');
        cardElement.style.backgroundImage = `url(${card.image})`;
        collectedContainer.appendChild(cardElement);
    });

    document.getElementById('game-container').appendChild(collectedContainer);

    setTimeout(() => {
        collectedContainer.classList.add('visible');
    }, 10);

    setTimeout(() => {
        collectedContainer.classList.remove('visible');
        setTimeout(() => {
            collectedContainer.remove();
        }, 500);
    }, 2000);
}

socket.on('cardsCollected', (data) => {
    showCollectedCards(data.cards);
});

function showBottomCard() {
    if (gameData.bottomCard) {
        alert(`Die letzte Karte im Deck ist: ${gameData.bottomCard.value}${gameData.bottomCard.suit}`);
    }
}

function renderDeckIndicator() {
    const deckIndicator = document.querySelector('.deck-indicator');
    if (gameData.deckCount > 0) {
        deckIndicator.style.display = 'flex';
    } else {
        deckIndicator.style.display = 'none';
    }
}

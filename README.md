# Hunch

Prediction markets paid in ecash on a Fedimint federation. React, TypeScript, Tailwind CSS v3, Redux Toolkit, Nostr.

    npm install
    npm run dev

How it works: each bet is two escrows (maker and taker each fund one, the other is the recipient). The market creator is the oracle and
derives two arbiter keys per market (one for escrows funded by a YES backer, one for NO), so the contract alone tells it which side each
funder backs. Orders, takes, matches and results are Nostr events (kinds 30910, 30911, 9910, 9911, 9912, tag `t=hunch`).
If the oracle stays silent the escrows fall back to Refund.

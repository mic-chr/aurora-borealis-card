#!/bin/sh
# Keep the standalone card file identical to the copy bundled in the integration.
cd "$(dirname "$0")/.." && cp aurora-borealis-card.js custom_components/aurora_borealis/frontend/aurora-borealis-card.js

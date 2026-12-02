// Public, non-secret app config (also mirrored in public/js/config.js for offline clients).
export function config() {
  return {
    name: 'Gitarista',
    github: process.env.GITHUB_URL || 'https://github.com/ohmcodes/Node.Gitarista',
    donate: {
      buymeacoffee: 'https://www.buymeacoffee.com/ohmcodes',
      paypal: 'https://www.paypal.com/donate/?business=8389QZ23QRDPE&no_recurring=0&item_name=Game+Server%2FTools+Community+Donations&currency_code=CAD',
      patreon: 'https://www.patreon.com/cw/ohmcodes',
    },
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    itchClientId: process.env.ITCH_CLIENT_ID || '',
  };
}

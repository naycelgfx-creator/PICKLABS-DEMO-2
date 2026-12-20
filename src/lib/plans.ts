// PickLabs plans as listed on whop.com/picklabs (checked Dec 20, 2026). One source for every page.
export const WHOP = 'https://whop.com/picklabs/';
export const FREE_DISCORD = 'https://whop.com/picklabs/picklabs-free-access/';
export const PLANS = [
    { key: 'weekly', name: 'Weekly', price: '$25', per: '/week', note: '1-day trial', url: 'https://whop.com/picklabs/picklabs-pro/' },
    { key: 'monthly', name: 'Monthly', price: '$60', per: '/month', note: '1-day trial', url: 'https://whop.com/picklabs/picklabs-pro-copy/' },
    { key: '3m', name: '3 months', price: '$160', per: '', note: '', url: 'https://whop.com/picklabs/picklabs-pro-copy-fd/' },
    { key: '6m', name: '6 months', price: '$280', per: '', note: '', url: 'https://whop.com/picklabs/picklabs-pro-copy-db/' },
    { key: 'yearly', name: 'Yearly', price: '$500', per: '/year', note: 'About $9.62 a week', url: 'https://whop.com/picklabs/picklabs-pro-copy-52/' },
];
// What Pro includes, as the PickLabs Whop page describes it.
export const PRO = ['Daily Top Picks', 'Player props with last-10 charts', 'Live board and lineup alerts', 'VIP Discord and VIP chat'];


// Plain-language privacy policy. Keep it in step with what the code actually does:
// cloud accounts (src/lib/cloudAuth.ts), browser profiles, device saves and the odds key box.
const CONTACT = 'naycelgfx@gmail.com';
const UPDATED = 'December 21, 2026';

export function PrivacyPage() {
    return (
        <div className="site-container legal">
            <h1>Privacy policy</h1>
            <p className="legal__date">Last updated {UPDATED}</p>
            <p>PickLabs is sports research software at picklabs.bet. This page explains what we keep about you, where it lives, and how to remove it.</p>

            <h2>If you just look around</h2>
            <p>You can use most of PickLabs without an account. We don’t run advertising or tracking tools, and we don’t sell or share personal information. Our host, Vercel, keeps standard server logs (such as IP address and browser type) to run and protect the site.</p>

            <h2>If you create an account</h2>
            <p>PickLabs accounts are run by Supabase, our login and database provider. When you sign up we keep:</p>
            <ul>
                <li>Your email address.</li>
                <li>Your password, stored by Supabase only as a scrambled hash. We can’t read it.</li>
                <li>If you choose Continue with Google: the name, email and profile picture Google shares when you agree. We don’t get your Google password or access to your Gmail, Drive or other Google data.</li>
                <li>Sign-in records Supabase keeps for security, such as when you last signed in.</li>
            </ul>
            <p>We use your email only to sign you in, send confirmation and password-reset emails, and answer you if you contact us. We don’t send marketing email.</p>

            <h2>Your saved picks</h2>
            <p>Saved picks, watchlists and settings stay in your browser on this device. They go to your account only when you press Sync to account, and only you can read them there. You can load them on another device with Load from account.</p>

            <h2>Profiles saved only in this browser</h2>
            <p>If you use a profile saved only in this browser, everything about it stays on your device and never reaches us. Clearing your browser’s site data removes it.</p>

            <h2>Signing in to the iPhone app</h2>
            <p>The PickLabs iPhone app opens only for PickLabs members. When you choose Sign in with Whop, Whop tells us your Whop user ID, name and email, and picklabs.bet asks Whop whether your account has PickLabs. We don’t store any of that on our servers. Your phone gets a sealed sign-in pass that it keeps for 7 days, and each time the app opens it asks Whop again whether you’re still a member. Signing out in the app removes the pass from your phone.</p>
            <p>The Continue with Google button in the app is for the PickLabs admin account only. It checks that the Google account is the admin’s address and nothing else.</p>

            <h2>Keys you enter</h2>
            <p>If you add your own key for a sportsbook price feed, it’s kept only in your browser for that session and sent only to that provider. We never receive or store it.</p>

            <h2>Other services</h2>
            <p>PickLabs Pro is sold through Whop, and our community is on Discord. When you use those, their own privacy policies apply. We get no payment card details.</p>

            <h2>Deleting your data</h2>
            <p>Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a> from your account’s email address and we’ll delete your account and any saved picks synced to it. You can also stop using Google sign-in for PickLabs at any time in your Google account’s security settings.</p>

            <h2>Age</h2>
            <p>PickLabs is for adults 21 and over. We don’t knowingly collect information from anyone younger.</p>

            <h2>Changes and contact</h2>
            <p>If this policy changes, we’ll update this page and the date above. Questions: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
        </div>
    );
}

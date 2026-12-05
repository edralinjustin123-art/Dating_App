import LegalArticle from '../../components/LegalArticle';

export default function PrivacyScreen() {
  return <LegalArticle
    title="Privacy Policy"
    intro="DateMate uses the information you choose to provide to operate profiles, discovery, matches, conversations, and safety features."
    sections={[
      { title: 'Information you provide', body: 'Account email is handled by Supabase Authentication. Profile information may include your username, display name, birthday, optional gender, bio, interests, hobbies, optional location, and photos. Your birthday is used to calculate age and is not shown as a full date.' },
      { title: 'How information is used', body: 'Profile details are used to show eligible profiles in discovery. Likes, matches, messages, blocks, reports, and notifications are stored to provide the corresponding features and protect members.' },
      { title: 'Storage and access', body: 'Profile photos and chat images are stored in private Supabase Storage buckets. Database row-level security limits access to the profile owner, eligible viewers, conversation participants, or authorized moderators as appropriate.' },
      { title: 'Your controls', body: 'You can edit your profile, hide it from discovery, choose notification categories, block profiles, and report profiles or messages. Account deletion and export requests must be handled through the account support process configured by the service operator.' },
      { title: 'Retention and providers', body: 'DateMate relies on Supabase for authentication, database, storage, and realtime delivery. Information is retained as needed to provide the service, comply with law, resolve safety reports, and enforce these terms. Configure project retention, backups, and deletion policies before launch.' },
    ]}
  />;
}

import { representativePhoto } from '../../lib/representative';

/** The decorative category photograph behind a profile header (never presented as the business's own photo). */
export function ProfileCover({ kind, id }: { kind: string; id: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local category photograph, decorative */}
      <img className="profile__cover" src={representativePhoto(kind, id)} alt="" width={960} height={540} decoding="async" />
      <span className="profile__cover-shade" aria-hidden="true" />
    </>
  );
}

import { PageHeader } from "@/components/page-parts";
import { PlacePhoto } from "@/components/trip-cover";
import { countryName } from "@/lib/countries";
import { photos } from "@/lib/photos";

export const metadata = { title: "Photo credits" };

export default function Page() {
  return (
    <>
      <PageHeader title="Photo credits">Tosder&apos;s photos come from Wikimedia Commons. They are resized and cropped to fit. Thank you to everyone who shared them.</PageHeader>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {photos.map((photo) => (
          <li key={photo.page} className="overflow-hidden rounded-2xl border border-line bg-card">
            <PlacePhoto photo={photo} sizes="(min-width: 640px) 20rem, 100vw" className="h-40 w-full" />
            <div className="p-4">
              <h2 className="font-bold">{photo.place}, {countryName(photo.country)}</h2>
              <p className="break-words text-muted"><a href={photo.page} target="_blank" rel="noopener noreferrer" className="underline">{photo.by}</a>, {photo.licence}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

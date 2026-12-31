import "@fontsource-variable/hanken-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./sv.css";

/** The Shanghai Visa workspace has its own look: a full-bleed canvas inside the app shell. */
export default function ShanghaiVisaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sv -mx-4 -my-6 md:-mx-8 md:-my-8">
      <div className="sv-wrap">{children}</div>
    </div>
  );
}

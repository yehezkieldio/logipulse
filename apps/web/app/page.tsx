import { getHealth } from "../lib/api";

export default async function HomePage() {
  let health;
  try {
    health = await getHealth();
  } catch (error) {
    return (
      <main style={{ padding: "24px", fontFamily: "sans-serif" }}>
        <h1>Logipulse Dashboard</h1>
        <p>Unable to reach API health endpoint.</p>
        <pre>{String(error)}</pre>
      </main>
    );
  }

  return (
    <main style={{ padding: "24px", fontFamily: "sans-serif" }}>
      <h1>Logipulse Dashboard</h1>
      <p>API Status: {health.status}</p>
      <section>
        <h2>Service Readiness</h2>
        <ul>
          {Object.entries(health.services).map(([service, value]) => (
            <li key={service}>
              {service}: {value.status}
              {value.message ? ` - ${value.message}` : ""}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

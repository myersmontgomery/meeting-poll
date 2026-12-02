// ============================================================================
// Meeting Poll — configuration. This is the only file you edit per deployment.
// ============================================================================
window.POLL_CONFIG = {
  // From Supabase: Project Settings → API. The anon key is safe to publish;
  // the database only lets it call the three public functions.
  supabaseUrl: "https://uprpomhrudgkdxttyhbc.supabase.co",
  supabaseAnonKey: "sb_publishable_Fx9qgiznuxXKC2vTvalfzw_rSWrouCi",

  pollId: "la-psc-data-centers",            // must match polls.id in schema.sql
  title: "Louisiana data center power decisions: your view",
  intro:
    "The Louisiana Public Service Commission is deciding how to power large data centers, " +
    "including Entergy Louisiana's request for new gas-fired plants to serve Meta's data center " +
    "in Richland Parish. Takes about 2 minutes.",

  // Who is running this poll. Shown on every page — required for credibility.
  organizer: "The People's Promise Youth Division",
  organizerContact: "REPLACE: contact@example.com",

  // Where the summary is delivered. Verify names and emails at lpsc.louisiana.gov
  // before sending — two seats change hands in January 2027.
  recipients: [
    { name: "Eric Skrmetta",      role: "Commissioner, District 1 (term ending)", email: "dylan.mauberret@la.gov" },
    { name: "Jean-Paul Coussan",  role: "Commissioner, District 2",               email: "grayson.walsh@la.gov" },
    { name: "Davante Lewis",      role: "Commissioner, District 3",               email: "Davante.Lewis@la.gov" },
    { name: "Mike Francis",       role: "Commissioner, District 4",               email: "amy.abraham@la.gov" },
    { name: "Foster Campbell",    role: "Commissioner, District 5 (term ending)", email: "foster.campbell@la.gov" },
    { name: "Hilferty",           role: "Commissioner-elect, District 1",         email: "" },
    { name: "Atkins",             role: "Commissioner-elect, District 5",         email: "john.atkins@la.gov" },
  ],

  // Optional link to a public discussion space (Discord, Facebook group, etc.).
  // Leave "" to hide.
  discussionUrl: "",

  // ---- Poll questions. type: "single" | "multi" | "text". ------------------
  questions: [
    {
      id: "q_follow", type: "single", required: true,
      label: "How closely have you followed the Commission's data center decisions?",
      options: ["Very closely", "Somewhat", "Just learning about it"],
    },
    {
      id: "q_position", type: "single", required: true,
      label: "Entergy Louisiana has asked the Commission to approve seven new gas-fired power plants and related infrastructure to serve Meta's data center in Richland Parish. What is your view?",
      options: ["Strongly support", "Somewhat support", "Somewhat oppose", "Strongly oppose", "Not sure"],
    },
    {
      id: "q_bill", type: "single", required: true,
      label: "How concerned are you that this decision could affect your own electric bill?",
      options: ["Very concerned", "Somewhat concerned", "Not very concerned", "Not at all concerned"],
    },
    {
      id: "q_priorities", type: "multi", max: 2, required: true,
      label: "What should matter most to the Commission? Pick up to 2.",
      options: [
        "Keeping bills affordable",
        "Reliable power / fewer outages",
        "Jobs and economic development",
        "Air/water quality and public health",
        "Public access to project information",
        "Long-term energy mix and climate",
      ],
    },
    {
      id: "q_disclosure", type: "single", required: true,
      label: "Should companies that request large amounts of new power be required to make their power-use and jobs projections public before the Commission votes?",
      options: ["Yes", "No", "Not sure"],
    },
    {
      id: "q_utility", type: "single", required: false,
      label: "Who provides your electricity?",
      options: ["Entergy Louisiana", "Cleco", "SWEPCO", "An electric cooperative", "Other", "Not sure"],
    },
    {
      id: "q_comment", type: "text", required: false, maxLength: 500,
      label: "Anything you want the Commissioners to hear? (optional — may be quoted in the report, with your name only if you allow it below)",
    },
  ],

  smsConsentText:
    "I agree to receive automated text messages from the organizer about future polls on this " +
    "issue at the number provided. Consent is not a condition of participating. Message and data " +
    "rates may apply. Reply STOP to opt out at any time.",

  parishes: [
    "Acadia","Allen","Ascension","Assumption","Avoyelles","Beauregard","Bienville","Bossier",
    "Caddo","Calcasieu","Caldwell","Cameron","Catahoula","Claiborne","Concordia","De Soto",
    "East Baton Rouge","East Carroll","East Feliciana","Evangeline","Franklin","Grant","Iberia",
    "Iberville","Jackson","Jefferson","Jefferson Davis","Lafayette","Lafourche","LaSalle","Lincoln",
    "Livingston","Madison","Morehouse","Natchitoches","Orleans","Ouachita","Plaquemines",
    "Pointe Coupee","Rapides","Red River","Richland","Sabine","St. Bernard","St. Charles",
    "St. Helena","St. James","St. John the Baptist","St. Landry","St. Martin","St. Mary",
    "St. Tammany","Tangipahoa","Tensas","Terrebonne","Union","Vermilion","Vernon","Washington",
    "Webster","West Baton Rouge","West Carroll","West Feliciana","Winn","I don't live in Louisiana",
  ],
};

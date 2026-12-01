export const gates=[
  {
    "group": "Breathing / chest pain",
    "id": "upper",
    "title": "Upper-airway noise or swelling",
    "prompt": "Assess voice, drooling, choking and exposure; minimize agitation in severe obstruction.",
    "refs": [
      "033",
      "043",
      "044",
      "136",
      "135",
      "032",
      "040",
      "041"
    ],
    "findings": [
      {
        "title": "Stridor",
        "id": "Stridor",
        "refs": [
          "033",
          "043",
          "044",
          "135",
          "136"
        ]
      },
      {
        "title": "Abrupt choking",
        "id": "Abrupt choking",
        "refs": [
          "033",
          "032"
        ]
      },
      {
        "title": "Drooling / unable to swallow",
        "id": "Drooling / unable to swallow",
        "refs": [
          "044",
          "033"
        ]
      },
      {
        "title": "Tongue or lip swelling",
        "id": "Tongue or lip swelling",
        "refs": [
          "135",
          "136"
        ]
      },
      {
        "title": "Barking cough",
        "id": "Barking cough",
        "refs": [
          "043"
        ]
      }
    ]
  },
  {
    "group": "Breathing / chest pain",
    "id": "lower",
    "title": "Wheeze, crackles, hypoxemia or fatigue",
    "prompt": "Assess air entry, breathing effort, oxygenation and ventilation. Exhaustion or a silent chest is dangerous.",
    "refs": [
      "030",
      "031",
      "026",
      "003",
      "035",
      "045",
      "046",
      "028",
      "034",
      "039",
      "042",
      "047",
      "036",
      "037",
      "038"
    ],
    "findings": [
      {
        "title": "Wheeze / prolonged expiration",
        "id": "Wheeze / prolonged expiration",
        "refs": [
          "030",
          "031",
          "045",
          "047"
        ]
      },
      {
        "title": "Bilateral crackles",
        "id": "Bilateral crackles",
        "refs": [
          "003",
          "026",
          "035",
          "028"
        ]
      },
      {
        "title": "Orthopnea",
        "id": "Orthopnea",
        "refs": [
          "003",
          "026"
        ]
      },
      {
        "title": "Abrupt dyspnea",
        "id": "Abrupt dyspnea",
        "refs": [
          "026",
          "036",
          "037",
          "038",
          "032"
        ]
      },
      {
        "title": "Marked hypertension",
        "id": "Marked hypertension",
        "refs": [
          "026",
          "029"
        ]
      },
      {
        "title": "Fever",
        "id": "Fever",
        "refs": [
          "035",
          "045"
        ]
      },
      {
        "title": "Respiratory fatigue / declining effort",
        "id": "Respiratory fatigue / declining effort",
        "refs": [
          "046",
          "030",
          "031"
        ]
      },
      {
        "title": "Unilateral reduction in air entry",
        "id": "Unilateral reduction in air entry",
        "refs": [
          "037",
          "038",
          "034",
          "169"
        ]
      }
    ]
  },
  {
    "group": "Breathing / chest pain",
    "id": "chest",
    "title": "Chest symptoms or abrupt dyspnea",
    "prompt": "Evaluate ECG and focused examination without delaying care. A normal ECG or saturation does not exclude dangerous causes.",
    "refs": [
      "001",
      "002",
      "007",
      "006",
      "036",
      "038",
      "037",
      "005",
      "004",
      "009",
      "024",
      "112",
      "114",
      "213",
      "216",
      "217"
    ],
    "findings": [
      {
        "title": "Pressure / heaviness",
        "id": "Pressure / heaviness",
        "refs": [
          "001",
          "002"
        ]
      },
      {
        "title": "Abrupt severe pain",
        "id": "Abrupt severe pain",
        "refs": [
          "007",
          "036",
          "037",
          "038"
        ]
      },
      {
        "title": "Pleuritic pain",
        "id": "Pleuritic pain",
        "refs": [
          "036",
          "004",
          "037",
          "035"
        ]
      },
      {
        "title": "Positional chest pain",
        "id": "Positional chest pain",
        "refs": [
          "004"
        ]
      },
      {
        "title": "Diaphoresis",
        "id": "Diaphoresis",
        "refs": [
          "001",
          "026",
          "048"
        ]
      },
      {
        "title": "Syncope / collapse",
        "id": "Syncope / collapse",
        "refs": [
          "007",
          "036",
          "005",
          "201"
        ]
      },
      {
        "title": "Pulse asymmetry",
        "id": "Pulse asymmetry",
        "refs": [
          "007"
        ]
      }
    ]
  },
  {
    "group": "Shock / rhythm",
    "id": "low-flow",
    "title": "Low flow or possible blood loss",
    "prompt": "Assess perfusion, mentation, pulses, serial BP and bleeding sources; hypotension can be late.",
    "refs": [
      "048",
      "049",
      "058",
      "060",
      "055",
      "054",
      "170",
      "005",
      "038",
      "036"
    ],
    "findings": [
      {
        "title": "Cool / clammy skin",
        "id": "Cool / clammy skin",
        "refs": [
          "048",
          "049",
          "060"
        ]
      },
      {
        "title": "Known or suspected bleeding",
        "id": "Known or suspected bleeding",
        "refs": [
          "060",
          "170",
          "119",
          "133"
        ]
      },
      {
        "title": "Recent fluid loss",
        "id": "Recent fluid loss",
        "refs": [
          "048",
          "054",
          "055"
        ]
      },
      {
        "title": "Congestion or crackles",
        "id": "Congestion or crackles",
        "refs": [
          "049",
          "003",
          "026"
        ]
      },
      {
        "title": "Weak pulses / poor perfusion",
        "id": "Weak pulses / poor perfusion",
        "refs": [
          "048",
          "049",
          "058",
          "059",
          "060"
        ]
      },
      {
        "title": "Measured hypotension",
        "id": "Measured hypotension",
        "refs": [
          "048",
          "049",
          "050",
          "051",
          "052",
          "058",
          "060"
        ]
      }
    ]
  },
  {
    "group": "Shock / rhythm",
    "id": "vasodilatory",
    "title": "Vasodilatory, allergic or neurogenic phenotype",
    "prompt": "Assess infection, exposure, spinal injury and medications. Mixed shock is possible.",
    "refs": [
      "050",
      "052",
      "051",
      "059",
      "061",
      "053",
      "062",
      "063",
      "064"
    ],
    "findings": [
      {
        "title": "Suspected infection",
        "id": "Suspected infection",
        "refs": [
          "050",
          "053"
        ]
      },
      {
        "title": "Possible allergen exposure",
        "id": "Possible allergen exposure",
        "refs": [
          "052",
          "135"
        ]
      },
      {
        "title": "Possible spinal injury",
        "id": "Possible spinal injury",
        "refs": [
          "051",
          "173"
        ]
      },
      {
        "title": "Adrenal disease / steroid withdrawal",
        "id": "Adrenal disease / steroid withdrawal",
        "refs": [
          "061",
          "062",
          "063",
          "064"
        ]
      },
      {
        "title": "Warm skin",
        "id": "Warm skin",
        "refs": [
          "050",
          "052",
          "059"
        ]
      }
    ]
  },
  {
    "group": "Shock / rhythm",
    "id": "rhythm",
    "title": "Rate or rhythm disturbance",
    "prompt": "Confirm pulse and rhythm; determine whether the rate causes instability or is compensation. Follow arrest pathway immediately when indicated.",
    "refs": [
      "201",
      "010",
      "011",
      "012",
      "013",
      "014",
      "015",
      "016",
      "017",
      "018",
      "019",
      "020",
      "021",
      "022",
      "023",
      "025",
      "027",
      "208",
      "209",
      "199"
    ],
    "findings": [
      {
        "title": "Slow measured heart rate",
        "id": "Slow measured heart rate",
        "refs": [
          "011",
          "012",
          "013",
          "014",
          "208"
        ]
      },
      {
        "title": "Fast measured heart rate",
        "id": "Fast measured heart rate",
        "refs": [
          "019",
          "020",
          "021",
          "022",
          "023",
          "025",
          "027",
          "209"
        ]
      },
      {
        "title": "Wide-complex ECG rhythm",
        "id": "Wide-complex ECG rhythm",
        "refs": [
          "021",
          "022",
          "023",
          "094",
          "143"
        ]
      },
      {
        "title": "Irregular ECG rhythm",
        "id": "Irregular ECG rhythm",
        "refs": [
          "025",
          "022"
        ]
      },
      {
        "title": "Pulseless on arrest assessment",
        "id": "Pulseless on arrest assessment",
        "refs": [
          "015",
          "016",
          "017",
          "018",
          "199"
        ]
      },
      {
        "title": "Pacemaker history",
        "id": "Pacemaker history",
        "refs": [
          "014"
        ]
      }
    ]
  },
  {
    "group": "Neurological / behavioral",
    "id": "focal",
    "title": "Focal deficit or acute neurological change",
    "prompt": "Establish last known well, glucose, deficit pattern and trajectory; follow stroke destination rules.",
    "refs": [
      "065",
      "066",
      "078",
      "070",
      "174",
      "069",
      "068",
      "071"
    ],
    "findings": [
      {
        "title": "Focal weakness, speech or vision deficit",
        "id": "Focal weakness, speech or vision deficit",
        "refs": [
          "065",
          "066",
          "078"
        ]
      },
      {
        "title": "Abrupt severe headache",
        "id": "Abrupt severe headache",
        "refs": [
          "065",
          "070"
        ]
      },
      {
        "title": "Head trauma history",
        "id": "Head trauma history",
        "refs": [
          "174",
          "070"
        ]
      },
      {
        "title": "Meningeal signs / fever history",
        "id": "Meningeal signs / fever history",
        "refs": [
          "069"
        ]
      },
      {
        "title": "Symptoms resolved before examination",
        "id": "Symptoms resolved before examination",
        "refs": [
          "066",
          "065"
        ]
      }
    ]
  },
  {
    "group": "Neurological / behavioral",
    "id": "global",
    "title": "Global confusion, collapse or seizure",
    "prompt": "Assess oxygenation, perfusion, glucose, temperature, exposure and recovery toward baseline.",
    "refs": [
      "198",
      "082",
      "067",
      "076",
      "093",
      "159",
      "056",
      "092",
      "091",
      "077",
      "086"
    ],
    "findings": [
      {
        "title": "Measured low glucose",
        "id": "Measured low glucose",
        "refs": [
          "082"
        ]
      },
      {
        "title": "Observed seizure activity",
        "id": "Observed seizure activity",
        "refs": [
          "067",
          "076",
          "077"
        ]
      },
      {
        "title": "Hypoventilation",
        "id": "Hypoventilation",
        "refs": [
          "159",
          "146",
          "166",
          "046"
        ]
      },
      {
        "title": "Global confusion",
        "id": "Global confusion",
        "refs": [
          "198",
          "093",
          "082",
          "069",
          "092"
        ]
      },
      {
        "title": "Fever with seizure",
        "id": "Fever with seizure",
        "refs": [
          "077",
          "069"
        ]
      },
      {
        "title": "Failure to return to baseline",
        "id": "Failure to return to baseline",
        "refs": [
          "076",
          "198",
          "065",
          "093"
        ]
      }
    ]
  },
  {
    "group": "Neurological / behavioral",
    "id": "behavior",
    "title": "Agitation, hallucinations or abnormal movement",
    "prompt": "Assess safety, capacity, abnormal physiology and toxidromes before attributing symptoms to psychiatry.",
    "refs": [
      "080",
      "207",
      "074",
      "075",
      "079",
      "147",
      "072",
      "073",
      "148",
      "152"
    ],
    "findings": [
      {
        "title": "Acute agitation",
        "id": "Acute agitation",
        "refs": [
          "080",
          "207",
          "147",
          "148",
          "152"
        ]
      },
      {
        "title": "Hallucinations / disorganized thinking",
        "id": "Hallucinations / disorganized thinking",
        "refs": [
          "074",
          "207",
          "147"
        ]
      },
      {
        "title": "Panic symptoms",
        "id": "Panic symptoms",
        "refs": [
          "075",
          "039"
        ]
      },
      {
        "title": "Involuntary sustained contractions",
        "id": "Involuntary sustained contractions",
        "refs": [
          "079"
        ]
      },
      {
        "title": "Possible substance withdrawal",
        "id": "Possible substance withdrawal",
        "refs": [
          "152",
          "153"
        ]
      }
    ]
  },
  {
    "group": "Abdominal / GU / pregnancy",
    "id": "bleeding",
    "title": "Bleeding, abrupt pain or shock",
    "prompt": "Check perfusion and serial abdominal findings. Consider concealed hemorrhage and ischemia.",
    "refs": [
      "119",
      "006",
      "122",
      "121",
      "120",
      "170",
      "060",
      "109"
    ],
    "findings": [
      {
        "title": "Hematemesis, melena or hematochezia",
        "id": "Hematemesis, melena or hematochezia",
        "refs": [
          "119",
          "102"
        ]
      },
      {
        "title": "Abrupt severe abdominal pain",
        "id": "Abrupt severe abdominal pain",
        "refs": [
          "006",
          "121",
          "120",
          "122"
        ]
      },
      {
        "title": "Guarding or peritoneal signs",
        "id": "Guarding or peritoneal signs",
        "refs": [
          "120",
          "106",
          "121"
        ]
      },
      {
        "title": "Pregnancy possible",
        "id": "Pregnancy possible",
        "refs": [
          "122",
          "125",
          "126"
        ]
      },
      {
        "title": "Pain out of proportion",
        "id": "Pain out of proportion",
        "refs": [
          "121"
        ]
      }
    ]
  },
  {
    "group": "Abdominal / GU / pregnancy",
    "id": "local",
    "title": "Localized pain, vomiting or obstruction",
    "prompt": "Characterize location, radiation, onset, bowel and urinary symptoms and pregnancy possibility.",
    "refs": [
      "101",
      "102",
      "103",
      "104",
      "105",
      "106",
      "107",
      "108",
      "110",
      "111",
      "112",
      "113",
      "114",
      "115",
      "116",
      "117",
      "118",
      "214",
      "215"
    ],
    "findings": [
      {
        "title": "Right upper quadrant pain",
        "id": "Right upper quadrant pain",
        "refs": [
          "103",
          "101"
        ]
      },
      {
        "title": "Epigastric pain",
        "id": "Epigastric pain",
        "refs": [
          "104",
          "102",
          "112",
          "001"
        ]
      },
      {
        "title": "Right lower quadrant pain",
        "id": "Right lower quadrant pain",
        "refs": [
          "106"
        ]
      },
      {
        "title": "Flank pain / urinary symptoms",
        "id": "Flank pain / urinary symptoms",
        "refs": [
          "105",
          "107",
          "108"
        ]
      },
      {
        "title": "Vomiting / distention",
        "id": "Vomiting / distention",
        "refs": [
          "110",
          "111",
          "104"
        ]
      },
      {
        "title": "Pelvic or testicular pain",
        "id": "Pelvic or testicular pain",
        "refs": [
          "115",
          "116",
          "117",
          "118",
          "122"
        ]
      }
    ]
  },
  {
    "group": "Abdominal / GU / pregnancy",
    "id": "ob",
    "title": "Pregnancy, labor or postpartum",
    "prompt": "Assess gestation, bleeding, contractions, BP and delivery imminence; prioritize maternal stabilization.",
    "refs": [
      "122",
      "123",
      "124",
      "125",
      "126",
      "127",
      "128",
      "129",
      "130",
      "131",
      "132",
      "133",
      "211"
    ],
    "findings": [
      {
        "title": "Bleeding during pregnancy",
        "id": "Bleeding during pregnancy",
        "refs": [
          "122",
          "125",
          "126"
        ]
      },
      {
        "title": "Hypertension / neurologic symptoms in pregnancy",
        "id": "Hypertension / neurologic symptoms in pregnancy",
        "refs": [
          "127",
          "128",
          "129"
        ]
      },
      {
        "title": "Contractions / imminent delivery",
        "id": "Contractions / imminent delivery",
        "refs": [
          "123",
          "124",
          "130"
        ]
      },
      {
        "title": "Postpartum bleeding",
        "id": "Postpartum bleeding",
        "refs": [
          "133"
        ]
      },
      {
        "title": "Maternal cardiac arrest",
        "id": "Maternal cardiac arrest",
        "refs": [
          "132"
        ]
      }
    ]
  },
  {
    "group": "Infection / allergy / toxins",
    "id": "infection",
    "title": "Fever, hypothermia or systemic illness",
    "prompt": "Assess perfusion, respiration, mentation, infection source and risk factors.",
    "refs": [
      "053",
      "050",
      "057",
      "069",
      "035",
      "210",
      "138",
      "139",
      "054"
    ],
    "findings": [
      {
        "title": "Fever",
        "id": "Fever",
        "refs": [
          "053",
          "057",
          "069",
          "035",
          "210"
        ]
      },
      {
        "title": "Low measured temperature",
        "id": "Low measured temperature",
        "refs": [
          "053",
          "050",
          "191"
        ]
      },
      {
        "title": "Suspected infection",
        "id": "Suspected infection",
        "refs": [
          "053",
          "050",
          "057"
        ]
      },
      {
        "title": "Weak pulses / poor perfusion",
        "id": "Weak pulses / poor perfusion",
        "refs": [
          "050",
          "053"
        ]
      },
      {
        "title": "Global confusion",
        "id": "Global confusion",
        "refs": [
          "053",
          "069",
          "093"
        ]
      }
    ]
  },
  {
    "group": "Infection / allergy / toxins",
    "id": "allergy",
    "title": "Allergic reaction, edema or exposure",
    "prompt": "Look for multisystem involvement, airway symptoms and circulatory compromise.",
    "refs": [
      "135",
      "136",
      "134",
      "052",
      "137",
      "140",
      "141",
      "142",
      "160",
      "161",
      "164"
    ],
    "findings": [
      {
        "title": "Urticaria / generalized rash",
        "id": "Urticaria / generalized rash",
        "refs": [
          "134",
          "135"
        ]
      },
      {
        "title": "Tongue or lip swelling",
        "id": "Tongue or lip swelling",
        "refs": [
          "135",
          "136"
        ]
      },
      {
        "title": "Possible allergen exposure",
        "id": "Possible allergen exposure",
        "refs": [
          "052",
          "135"
        ]
      },
      {
        "title": "Smoke or combustion exposure",
        "id": "Smoke or combustion exposure",
        "refs": [
          "160",
          "161",
          "197"
        ]
      },
      {
        "title": "Marked secretions / cholinergic features",
        "id": "Marked secretions / cholinergic features",
        "refs": [
          "155",
          "164"
        ]
      }
    ]
  },
  {
    "group": "Infection / allergy / toxins",
    "id": "toxic",
    "title": "Toxidrome or metabolic disturbance",
    "prompt": "Check glucose, ECG, temperature, pupils, ventilation and exposure history. Mixed ingestions can mimic one another.",
    "refs": [
      "203",
      "204",
      "205",
      "081",
      "082",
      "083",
      "084",
      "085",
      "086",
      "087",
      "088",
      "089",
      "090",
      "091",
      "092",
      "093",
      "094",
      "095",
      "096",
      "097",
      "098",
      "099",
      "100",
      "143",
      "144",
      "145",
      "146",
      "147",
      "148",
      "149",
      "150",
      "151",
      "152",
      "153",
      "154",
      "155",
      "156",
      "157",
      "158",
      "159",
      "160",
      "161",
      "162",
      "163",
      "164",
      "165",
      "166",
      "219"
    ],
    "findings": [
      {
        "title": "Hypoventilation",
        "id": "Hypoventilation",
        "refs": [
          "159",
          "146",
          "166"
        ]
      },
      {
        "title": "Marked hyperventilation",
        "id": "Marked hyperventilation",
        "refs": [
          "086",
          "096",
          "145",
          "039"
        ]
      },
      {
        "title": "Measured low glucose",
        "id": "Measured low glucose",
        "refs": [
          "082"
        ]
      },
      {
        "title": "Measured high glucose",
        "id": "Measured high glucose",
        "refs": [
          "083",
          "096",
          "097"
        ]
      },
      {
        "title": "Wide-complex ECG rhythm",
        "id": "Wide-complex ECG rhythm",
        "refs": [
          "094",
          "143"
        ]
      },
      {
        "title": "Possible medication or chemical exposure",
        "id": "Possible medication or chemical exposure",
        "refs": [
          "143",
          "144",
          "145",
          "149",
          "154",
          "155",
          "203"
        ]
      },
      {
        "title": "Dialysis / renal failure history",
        "id": "Dialysis / renal failure history",
        "refs": [
          "091",
          "094",
          "100",
          "212"
        ]
      }
    ]
  },
  {
    "group": "Trauma / environment / child",
    "id": "injury",
    "title": "Injury with possible occult threat",
    "prompt": "Control major bleeding and assess ventilation, perfusion and neurological status.",
    "refs": [
      "167",
      "168",
      "169",
      "170",
      "171",
      "172",
      "173",
      "174",
      "175",
      "176",
      "177",
      "178",
      "179",
      "180",
      "181",
      "182",
      "060",
      "038",
      "213"
    ],
    "findings": [
      {
        "title": "External major bleeding",
        "id": "External major bleeding",
        "refs": [
          "060",
          "175"
        ]
      },
      {
        "title": "Chest trauma",
        "id": "Chest trauma",
        "refs": [
          "167",
          "168",
          "169",
          "176",
          "177",
          "180",
          "038"
        ]
      },
      {
        "title": "Abdominal / pelvic trauma",
        "id": "Abdominal / pelvic trauma",
        "refs": [
          "170",
          "171",
          "179"
        ]
      },
      {
        "title": "Head trauma history",
        "id": "Head trauma history",
        "refs": [
          "174",
          "070"
        ]
      },
      {
        "title": "Possible spinal injury",
        "id": "Possible spinal injury",
        "refs": [
          "051",
          "173"
        ]
      },
      {
        "title": "Crush injury / prolonged compression",
        "id": "Crush injury / prolonged compression",
        "refs": [
          "181",
          "182"
        ]
      }
    ]
  },
  {
    "group": "Trauma / environment / child",
    "id": "environment",
    "title": "Heat, cold, burns or inhalation",
    "prompt": "Ensure scene safety and stop exposure. Assess core temperature, airway, mentation and perfusion.",
    "refs": [
      "183",
      "184",
      "185",
      "186",
      "187",
      "188",
      "189",
      "190",
      "191",
      "192",
      "193",
      "194",
      "195",
      "196",
      "197",
      "206"
    ],
    "findings": [
      {
        "title": "Thermal burn exposure",
        "id": "Thermal burn exposure",
        "refs": [
          "183",
          "184",
          "185",
          "186"
        ]
      },
      {
        "title": "Chemical exposure",
        "id": "Chemical exposure",
        "refs": [
          "187",
          "154"
        ]
      },
      {
        "title": "Electrical or lightning exposure",
        "id": "Electrical or lightning exposure",
        "refs": [
          "188",
          "190"
        ]
      },
      {
        "title": "Heat exposure / elevated core temperature",
        "id": "Heat exposure / elevated core temperature",
        "refs": [
          "192",
          "193",
          "194",
          "195"
        ]
      },
      {
        "title": "Cold exposure / low core temperature",
        "id": "Cold exposure / low core temperature",
        "refs": [
          "191",
          "196"
        ]
      },
      {
        "title": "Smoke or combustion exposure",
        "id": "Smoke or combustion exposure",
        "refs": [
          "197",
          "160",
          "161"
        ]
      }
    ]
  },
  {
    "group": "Trauma / environment / child",
    "id": "child",
    "title": "Child or newly born patient",
    "prompt": "Use age-specific first impression and assess work of breathing and circulation. Neonatal resuscitation is distinct.",
    "refs": [
      "045",
      "043",
      "054",
      "077",
      "131",
      "046",
      "030",
      "044",
      "050",
      "063"
    ],
    "findings": [
      {
        "title": "Increased pediatric breathing effort",
        "id": "Increased pediatric breathing effort",
        "refs": [
          "045",
          "043",
          "030",
          "046"
        ]
      },
      {
        "title": "Reduced intake / fluid loss",
        "id": "Reduced intake / fluid loss",
        "refs": [
          "054",
          "048"
        ]
      },
      {
        "title": "Fever with seizure",
        "id": "Fever with seizure",
        "refs": [
          "077",
          "069"
        ]
      },
      {
        "title": "Newborn transition concern",
        "id": "Newborn transition concern",
        "refs": [
          "131"
        ]
      },
      {
        "title": "Abnormal pediatric appearance or circulation",
        "id": "Abnormal pediatric appearance or circulation",
        "refs": [
          "046",
          "050",
          "054"
        ]
      }
    ]
  },
  {
    "group": "Reassessment / uncertainty",
    "id": "response",
    "title": "Response to intervention",
    "prompt": "Verify intervention delivery and monitoring. Response can support a mechanism but is not diagnostic.",
    "refs": [
      "198",
      "201",
      "202",
      "219",
      "199",
      "200"
    ],
    "findings": [
      {
        "title": "Observed improvement",
        "id": "Observed improvement",
        "refs": []
      },
      {
        "title": "No observed improvement",
        "id": "No observed improvement",
        "refs": []
      },
      {
        "title": "Observed deterioration",
        "id": "Observed deterioration",
        "refs": []
      }
    ]
  },
  {
    "group": "Reassessment / uncertainty",
    "id": "mimic",
    "title": "Reopen differential / mixed disease",
    "prompt": "Reassess threats, time-critical alternatives, medication effects and mixed mechanisms.",
    "refs": [
      "200",
      "203",
      "205",
      "207",
      "206",
      "208",
      "209",
      "210",
      "212",
      "213",
      "214",
      "215",
      "216",
      "217",
      "218"
    ],
    "findings": [
      {
        "title": "Conflicting findings",
        "id": "Conflicting findings",
        "refs": []
      },
      {
        "title": "Important assessment incomplete",
        "id": "Important assessment incomplete",
        "refs": []
      },
      {
        "title": "Possible intervention-related deterioration",
        "id": "Possible intervention-related deterioration",
        "refs": [
          "203",
          "205"
        ]
      }
    ]
  },
  {
    "group": "Reassessment / uncertainty",
    "id": "disposition",
    "title": "Disposition and communication",
    "prompt": "Use applicable transport and notification rules; communicate uncertainty, trends and treatment response.",
    "refs": [
      "199",
      "211",
      "212",
      "213",
      "202"
    ],
    "findings": [
      {
        "title": "Destination / capability needs review",
        "id": "Destination / capability needs review",
        "refs": []
      },
      {
        "title": "Handoff / notification needs review",
        "id": "Handoff / notification needs review",
        "refs": []
      }
    ]
  }
];
export const titles={
  "100": "Dialysis emergencies",
  "101": "Hepatitis",
  "102": "Gastritis and gastropathy",
  "103": "Gallbladder and biliary disease",
  "104": "Acute pancreatitis",
  "105": "Nephrolithiasis and renal colic",
  "106": "Acute appendicitis",
  "107": "Bladder disorders and urinary tract pain",
  "108": "Prostate disorders",
  "109": "Splenomegaly and splenic complications",
  "110": "Bowel obstruction",
  "111": "Gastroenteritis",
  "112": "Gastroesophageal reflux disease (GERD)",
  "113": "Hiatal hernia",
  "114": "Distal esophageal spasm",
  "115": "Pelvic inflammatory disease (PID)",
  "116": "Ovarian cyst and cyst complications",
  "117": "Ovarian / adnexal torsion",
  "118": "Testicular torsion",
  "119": "Gastrointestinal hemorrhage",
  "120": "Perforated viscus and peritonitis",
  "121": "Acute mesenteric ischemia",
  "122": "Ectopic pregnancy",
  "123": "Abnormal fetal presentation: breech and limb",
  "124": "Umbilical cord prolapse",
  "125": "Placenta previa",
  "126": "Placental abruption",
  "127": "HELLP syndrome",
  "128": "Eclampsia",
  "129": "Preeclampsia",
  "130": "Normal labor and delivery: physiology and complications",
  "131": "Neonatal transition and resuscitation",
  "132": "Maternal cardiac arrest",
  "133": "Pregnancy-related and postpartum hemorrhage",
  "134": "Urticaria: isolated cutaneous reaction",
  "135": "Systemic anaphylaxis",
  "136": "Drug-induced angioedema",
  "137": "Allergic rhinitis",
  "138": "Viral upper respiratory infection",
  "139": "Acute and chronic rhinosinusitis",
  "140": "Nasal polyps",
  "141": "Nasal ulceration and mucosal lesions",
  "142": "Epistaxis: anterior and posterior bleeding",
  "143": "Tricyclic antidepressant toxicity",
  "144": "Acetaminophen toxicity",
  "145": "Salicylate toxicity",
  "146": "Sedative / CNS depressant toxicity",
  "147": "Stimulant / sympathomimetic toxicity",
  "148": "Anticholinergic toxicity",
  "149": "Cardiotoxic medications: class overview",
  "150": "Solvent / hydrocarbon exposure",
  "151": "Alcohol intoxication (ethanol)",
  "152": "Alcohol withdrawal / delirium tremens",
  "153": "Other withdrawal syndromes",
  "154": "Cleaning-agent exposure / caustic ingestion",
  "155": "Insecticide poisoning",
  "156": "Scorpion envenomation",
  "157": "Cocaine toxicity",
  "158": "Methamphetamine toxicity",
  "159": "Opioid toxicity",
  "160": "Cyanide poisoning",
  "161": "Carbon monoxide poisoning",
  "162": "Calcium channel blocker toxicity",
  "163": "Beta-blocker toxicity",
  "164": "Organophosphate toxicity",
  "165": "Toxic alcohols: methanol / ethylene glycol",
  "166": "Benzodiazepine toxicity",
  "167": "Flail chest",
  "168": "Open chest wound / open pneumothorax",
  "169": "Hemothorax",
  "170": "Intra-abdominal hemorrhage",
  "171": "Pelvic fracture",
  "172": "Femur fracture",
  "173": "Spinal fracture and traumatic cord injury",
  "174": "Traumatic brain injury / head trauma",
  "175": "Extremity fracture",
  "176": "Thoracic injury / chest wall trauma",
  "177": "Myocardial contusion / blunt cardiac injury",
  "178": "Traumatic cardiac arrest",
  "179": "Abdominal evisceration",
  "180": "Pulmonary contusion",
  "181": "Crush injury and rhabdomyolysis",
  "182": "Acute compartment syndrome",
  "183": "Superficial burn (first degree)",
  "184": "Partial-thickness burn (second degree)",
  "185": "Full-thickness burn (third degree)",
  "186": "Thermal burn and systemic burn shock",
  "187": "Chemical burn",
  "188": "Electrical injury / electrical burn",
  "189": "Radiation injury / cutaneous radiation burn",
  "190": "Lightning injury",
  "191": "Systemic hypothermia",
  "192": "Heat cramps / exercise-associated muscle cramping",
  "193": "Heat exhaustion",
  "194": "Heat stroke",
  "195": "Hyperthermia: nonenvironmental and drug-related",
  "196": "Frost injury / local cold injury",
  "197": "Smoke inhalation: thermal and toxic injury",
  "198": "Altered mental status and syncope",
  "199": "Medical versus traumatic cardiac arrest",
  "200": "Cardiac disease as dyspnea, tachycardia or hyperkalemia context",
  "201": "Dysrhythmia as a cause of shock",
  "202": "Unclassified shock, metabolic and traumatic terminology",
  "203": "General poisoning, medication adverse effect and overdose",
  "204": "Inhaled versus ingested toxins: route-based assessment",
  "205": "Medication nonadherence and medication-associated illness",
  "206": "Environmental exposure and temperature disturbances",
  "207": "Psychiatric disorder versus medical mimic",
  "208": "Physiologic / athletic bradycardia",
  "209": "Physiologic tachycardia: exertion, fever, pain and stress",
  "210": "Fever as physiology and clinical presentation",
  "211": "Pregnancy-associated hemodynamic change",
  "212": "Dialysis status as a clinical context",
  "213": "Traumatic versus medical chest pain and nonspecific trauma",
  "214": "Musculoskeletal pain",
  "215": "Visceral and abdominal pain",
  "216": "Cardiac pain",
  "217": "Pleural and respiratory pain",
  "218": "Neurogenic / neuropathic pain",
  "219": "Electrolyte disturbance: broad interpretation framework",
  "001": "Acute myocardial infarction",
  "002": "Angina / ischemic chest pain",
  "003": "Heart failure / cardiogenic pulmonary edema",
  "004": "Acute pericarditis",
  "005": "Cardiac tamponade",
  "006": "Aortic aneurysm",
  "007": "Aortic dissection",
  "008": "Primary hypertension",
  "009": "Valvular heart disease",
  "010": "Wolff-Parkinson-White syndrome",
  "011": "Sinus bradycardia",
  "012": "Atrioventricular block",
  "013": "Sinus node dysfunction",
  "014": "Pacemaker malfunction / failure",
  "015": "Ventricular fibrillation",
  "016": "Pulseless ventricular tachycardia",
  "017": "Asystole",
  "018": "Pulseless electrical activity",
  "019": "Sinus tachycardia",
  "020": "Supraventricular tachycardia",
  "021": "Monomorphic VT with a pulse",
  "022": "Torsades de pointes / polymorphic VT",
  "023": "Undifferentiated wide-complex tachycardia",
  "024": "Cardiomyopathy",
  "025": "Atrial fibrillation",
  "026": "SCAPE",
  "027": "Atrial flutter",
  "028": "Noncardiogenic pulmonary edema / ARDS",
  "029": "Hypertensive emergency",
  "030": "Asthma / acute bronchospasm",
  "031": "COPD exacerbation",
  "032": "Aspiration / aspiration-related lung injury",
  "033": "Foreign body airway obstruction",
  "034": "Pleural effusion",
  "035": "Pneumonia",
  "036": "Pulmonary embolism",
  "037": "Pneumothorax (non-tension)",
  "038": "Tension pneumothorax",
  "039": "Hyperventilation syndrome",
  "040": "Toxic inhalation injury",
  "041": "Caustic inhalation injury",
  "042": "Hypoxia / hypoxemic physiology",
  "043": "Croup (laryngotracheobronchitis)",
  "044": "Epiglottitis / supraglottitis",
  "045": "Bronchiolitis",
  "046": "Acute respiratory failure",
  "047": "Chronic bronchitis and emphysema",
  "048": "Hypovolemic shock",
  "049": "Cardiogenic shock",
  "050": "Septic shock",
  "051": "Neurogenic shock",
  "052": "Anaphylactic shock",
  "053": "Sepsis",
  "054": "Dehydration",
  "055": "Hypovolemia without shock",
  "056": "Vasovagal syncope / reflex hypotension",
  "057": "Non-septic infection",
  "058": "Obstructive shock",
  "059": "Distributive shock",
  "060": "Hemorrhagic shock",
  "061": "Adrenal insufficiency / adrenal crisis",
  "062": "Addison disease",
  "063": "Congenital adrenal hyperplasia (CAH)",
  "064": "Glucocorticoid-induced adrenal insufficiency",
  "065": "Acute ischemic / hemorrhagic stroke",
  "066": "Transient ischemic attack (TIA)",
  "067": "Seizure disorders / epilepsy",
  "068": "Intracranial tumor / structural CNS lesion",
  "069": "CNS infection: meningitis / encephalitis",
  "070": "Raised intracranial pressure (ICP)",
  "071": "Nontraumatic spinal cord lesion",
  "072": "Depressive disorders",
  "073": "Bipolar disorder",
  "074": "Schizophrenia spectrum / psychosis",
  "075": "Anxiety disorders / panic",
  "076": "Status epilepticus",
  "077": "Seizure with fever / febrile seizure",
  "078": "Large-vessel occlusion (LVO) stroke",
  "079": "Acute dystonic reaction",
  "080": "Acute agitation / behavioral emergency",
  "081": "Diabetes mellitus",
  "082": "Hypoglycemia",
  "083": "Hyperglycemia",
  "084": "Hyperthyroidism",
  "085": "Hypothyroidism",
  "086": "Acidosis: metabolic and respiratory",
  "087": "Alkalosis: metabolic and respiratory",
  "088": "Sodium disorders: hypo- and hypernatremia",
  "089": "Calcium disorders: hypo- and hypercalcemia",
  "090": "Magnesium disorders: hypo- and hypermagnesemia",
  "091": "Renal failure and uremia",
  "092": "Hepatic failure and hepatic encephalopathy",
  "093": "Other metabolic failure and encephalopathy",
  "094": "Hyperkalemia",
  "095": "Hypokalemia",
  "096": "Diabetic ketoacidosis (DKA)",
  "097": "Hyperosmolar hyperglycemic state (HHS)",
  "098": "Thyroid storm",
  "099": "Myxedema coma (decompensated hypothyroidism)"
};
export const byGate=new Map(gates.map(g=>[g.id,g]));
const knownFindings=new Set(gates.flatMap(g=>g.findings.map(f=>f.id)));
export function normalizeAssessment(value={}){
 const obj=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
 const active=Array.isArray(obj.gates)?[...new Set(obj.gates.filter(id=>byGate.has(id)))]:[];
 const findings=Object.fromEntries(Object.entries(obj.findings||{}).filter(([id,v])=>knownFindings.has(id)&&["present","absent","uncertain"].includes(v)));
 return {gates:active,findings,chapter:Object.hasOwn(titles,obj.chapter)?obj.chapter:"",query:typeof obj.query==="string"?obj.query.slice(0,200):"",fullText:obj.fullText===true,limit:Number.isInteger(obj.limit)?Math.min(240,Math.max(24,obj.limit)):24,sourcePage:Number.isInteger(obj.sourcePage)&&obj.sourcePage>=1&&obj.sourcePage<=362?obj.sourcePage:0,referenceOpen:obj.referenceOpen===true,recordedSignature:typeof obj.recordedSignature==='string'?obj.recordedSignature.slice(0,20000):'',recordedAt:Number.isFinite(obj.recordedAt)&&obj.recordedAt>0?obj.recordedAt:0};
}

export function relatedReferences(value){
 const state=normalizeAssessment(value), refs=new Map();
 const add=(id,why)=>{if(!refs.has(id))refs.set(id,new Set());refs.get(id).add(why)};
 for(const gid of state.gates){const g=byGate.get(gid);for(const id of g.refs)add(id,g.title);for(const f of g.findings)if(state.findings[f.id]==="present")for(const id of f.refs)add(id,"Draft finding: "+f.title);}
 return [...refs].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,reasons])=>({id,title:titles[id],reasons:[...reasons]}));
}

export function assessmentSeed(value,version="not imported"){
 const state=normalizeAssessment(value), active=new Set(state.gates.flatMap(id=>byGate.get(id).findings.map(f=>f.id)));
 const format=status=>Object.entries(state.findings).filter(([id,s])=>active.has(id)&&s===status).map(([id])=>id).join("; ");
 return {"Pathway reviewed":state.gates.map(id=>byGate.get(id).title).join(" / ")||"Integrated assessment","Assessment status":"Not assessed","Supporting findings":format("present"),"Conflicting findings / important alternatives":format("absent")?"Observed absent (not an exclusion): "+format("absent"):"","Not assessed / examination limits":format("uncertain")?"Uncertain: "+format("uncertain"):"","Reference version":"Integrated assessment v1; reference pack "+version,"Finding-state snapshot":{schema:"resus-record.findings.v1",selection:"gated",gates:[...state.gates],findings:Object.fromEntries(Object.entries(state.findings).filter(([id])=>active.has(id))),customNotes:""}};
}

export function validateReferencePack(value){
 if(!value||value.schema!=="resus-record.reference-pack.v1"||typeof value.version!=="string"||value.version.length>80||!Array.isArray(value.chapters)||value.chapters.length!==219||!Array.isArray(value.assessment)||!Array.isArray(value.supplements))throw Error("Invalid reference pack format.");
 const ids=new Set(),pages=new Set();
 const page=p=>{if(!p||!Number.isInteger(p.page)||p.page<1||p.page>362||pages.has(p.page)||typeof p.text!=="string"||!p.text.trim()||p.text.length>50000)throw Error("Invalid or duplicate source page.");pages.add(p.page);return {page:p.page,text:p.text};};
 const chapters=value.chapters.map(c=>{if(!c||typeof c.id!=="string"||!Object.hasOwn(titles,c.id)||ids.has(c.id)||typeof c.title!=="string"||!c.title.trim()||c.title.length>250||typeof c.category!=="string"||c.category.length>100||!Array.isArray(c.pages)||!c.pages.length)throw Error("Invalid chapter.");ids.add(c.id);return {id:c.id,title:c.title,category:c.category,pages:c.pages.map(page)};}).sort((a,b)=>a.id.localeCompare(b.id));
 const assessment=value.assessment.map(page).sort((a,b)=>a.page-b.page),supplements=value.supplements.map(page).sort((a,b)=>a.page-b.page);
 if(pages.size!==362||assessment.length!==25||assessment.some((p,i)=>p.page!==i+1))throw Error("Incomplete reference pack.");
 return {schema:value.schema,version:value.version,source:String(value.source||"Integrated reference").slice(0,200),notice:String(value.notice||"Educational; verify current protocol.").slice(0,1000),chapters,assessment,supplements};
}

export function referenceSearch(pack,query="",fullText=false){
 const norm=s=>String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 const words=norm(query).split(/\s+/).filter(Boolean);
 const list=pack?.chapters||Object.entries(titles).map(([id,title])=>({id,title,category:"",pages:[]}));
 return list.filter(c=>{const value=norm([c.id,c.title,c.category,fullText?c.pages.map(p=>p.text).join(" "):""].join(" "));return words.every(w=>value.includes(w));});
}

// Tap shortcuts for earlier quick-log records. These annotate existing fields;
// values, required fields, validation and the original event remain unchanged.
const single=choices=>({choices,choiceMode:'single'});
const multiple=choices=>({choices,choiceMode:'multiple'});
const presets=values=>({presets:values});

const procedureOptions={
 'Electrical therapy':{
  'Defibrillator model':single(['LIFEPAK 15','LIFEPAK 35','ZOLL X Series','Other']),
  'Shock number':presets([1,2,3,4,5,6]),
  'Energy actually delivered (J)':presets([50,70,100,120,150,200,300,360]),
  'Pacing rate (per min)':presets([60,70,80,90,100]),
  'Pacing current (mA)':presets([30,40,50,60,70,80,100,120]),
  'Sedation / analgesia':single(['See linked medication records','Not given','Withheld','Unknown'])
 },
 'Airway & breathing':{
  'Oxygen device':single(['Nasal cannula','Non-rebreather mask','Bag-mask ventilation','High-flow nasal oxygen','CPAP','Bilevel NIV','Ventilator','Other']),
  'Device / adjunct':multiple(['Oropharyngeal airway','Nasopharyngeal airway','Endotracheal tube','Supraglottic airway','Bougie','Stylet','Suction']),
  'Attempts':presets([1,2,3,4]),
  'Confirmation / subsequent reassessment':multiple(['Continuous waveform capnography','Tube visualized through cords','Bilateral chest rise','Bilateral breath sounds','Absent epigastric sounds','Ultrasound confirmation','Radiographic confirmation'])
 }
};

export function procedureEntryFields(type,definitions){
 const shortcuts=procedureOptions[type];
 if(!shortcuts||!Array.isArray(definitions))return definitions;
 return definitions.map(field=>{
  const options=field.type==='select'?single((field.options||[]).filter(value=>String(value)!=='')):{};
  return {...field,...options,...shortcuts[field.label]};
 });
}

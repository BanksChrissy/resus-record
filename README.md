# Clinical Workstation (formerly Resus Record)

Tablet-first clinical encounter assessment, reasoning, management, reassessment and documentation. The original resuscitation controls are retained as a dedicated workspace, not the default. The app remains static and local-first, with an autosaved active encounter, recoverable local archives, editable JSON backups, and client-generated PDFs. Clinical data stays out of the service-worker cache.

## AMR / MedicWest policy review · v59

**Use fictional cases only.** The [GMR Code of Business Conduct & Ethics](https://www.globalmedicalresponse.com/docs/about/code-of-business-conduct-ethics#page=15) requires approved systems for work. Approval for this app has not been established. Keep patient and company information in approved systems.

Open [AMR / MedicWest policies](https://bankschrissy.github.io/resus-record/#agency) or choose **Operations → AMR / MedicWest policies**. Search 19 topics by situation. The guide works offline after **Offline ready**. External source links require internet access. On older installations, select **Save drafts & update** when offered.

- Medication cards, Operations and selected Procedures offer related topics. The drug shortcuts are examples and do not classify a product or establish anyone’s scope. Record uses explicit encounter selections to suggest topics. Search text is discarded on closing the guide.
- The controlled substance worksheet shows reminders next to witness and discrepancy selections. The quantity comparison requires four explicit mL values. Neither a balance nor a recorded title verifies a witness. Saving cannot sign, submit, notify or certify compliance.
- [GMR’s code](https://www.globalmedicalresponse.com/docs/about/code-of-business-conduct-ethics#page=10) (May 28, 2026) and [SNHD regulations](https://media.southernnevadahealthdistrict.org/download/ems/2020/20200123-EMS-Regulations-FINAL.pdf#page=68) have separate source labels. Check both the GMR transaction requirements and SNHD § 1200.500 for leftover controlled unit doses.
- The 2015 MedicWest manual and undated controlled substance document inform review questions with PDF page references. Verify current Las Vegas revisions with the agency. Start in Okta → GMR People Services. The local documents and signatures are excluded from this repository.

## Workstation interface · v58

**Workup** uses the selected theme throughout the focused exam, reference reader and physical assessment. The action bar stays below an empty exam. When you select a presentation, the controls stay within reach on taller screens. After recording, the time replaces the draft count. **Record repeat** still requires confirmation.

**Front** and **Back** switch the map in place. R and L are the patient's sides. Purple regions and checked rows indicate a finding recorded for the displayed view. Unmarked regions have no entry for that view.

The empty Timeline opens six charting shortcuts. Starting from a shortcut opens a worksheet without logging an event. On small screens, Assessment keeps Findings and Vitals visible and groups scores, reassessment and trends under **All tools**. Medications keeps search and open references in place during weight edits. A pending weight change is labeled with the weight still in use.

Scroll down in Workup, Record, Procedures or Operations to reveal the section picker. The arrow returns to the top, and **SNHD** opens the county guide. When the viewport changes width, the app tries to keep the field or section you were reading in view. Survey progress counts entries in the current form. A draft only becomes a recorded assessment when you submit it.

## Phone layout

Workup and Record shortcuts adapt to the space available beside the right rail. On narrow screens, **Assess**, **Procs** and **Ops** open Assessment, Procedures and Operations. The SNHD guide, weight and save status stay in the encounter header. Folding or resizing the screen does not reload the worksheet.

For the optional responsive layout check, run `node scripts/test-layout.mjs` with Playwright and its WebKit browser installed. It uses a local server, fresh browser contexts and a synthetic draft. The 466 × 678 and 951 × 669 tests reserve 84 CSS pixels on the right to simulate the system strip. Confirm the layout and keyboard on the physical device before field use.

## Clark County field guide · December 29, 2026

Open **SNHD guide** from the encounter header, or go directly to [the field guide](https://bankschrissy.github.io/resus-record/#snhd). Closing it returns to your current worksheet. A running or paused CPR cycle stays visible above the guide. The eight existing workstation tools and saved encounter format are unchanged. On an older installation, use **Save drafts & update** while online. Wait for **Offline ready** before relying on the downloaded app shell.

### Field use and limits

- **Guide** searches topics, medications, facilities, tools and the 219 bundled clinical chapter titles. Use the star to keep frequently used items together. Search a protocol by its title, keywords or any page in its range.
- **Protocols** indexes 112 topics from the [SNHD July 1, 2026 manual](https://www.southernnevadahealthdistrict.org/programs/emergency-medical-services-trauma-system/regulations-manuals-protocols/). Summaries, scope reminders and related links are navigation aids. Read the full algorithm, footnotes and subsequent agency directives. Board approval alone does not establish an effective date.
- For offline full pages, use **Settings → Download SNHD PDF**, then select the original July 2026 PDF on that device. The importer checks the title and 183-page count, which cannot authenticate a document. **View saved pages** extracts the selected section with the bundled PDF library, removing interactive annotations. Open the excerpt separately if the preview does not scroll. The manual itself is not distributed in this repository. The online link follows the current SNHD file, which may be replaced with a different edition.
- **Drugs** uses the same encounter mode, kg weight and measured/estimated basis as Meds. Set your provider level in Settings. Unset displays all levels. There are 53 catalog entries and 42 formulary links. A link does not mean every indication is authorized. Each eligible regimen checks its indexed route, weight window, single-dose limits, relevant physician-order prompts and provider level. Confirm the actual preparation and enter its label amount and corresponding volume. The calculator does not audit cumulative doses, all contraindications or drug interactions. Check the independent order calculator for infusion arithmetic. Review a calculation in the medication editor without automatically recording an order, preparation or administration.
- Pediatric titrated naloxone and organophosphate atropine require manual review because the overdose algorithm and formulary differ (pp. 99, 162 and 173). The 20 kg glucagon boundary also requires confirmation (pp. 80 and 167). Supplemental drug cards do not enable county dose import.
- **Facilities** covers the [SNHD receiving hospital and alternate directories](https://www.southernnevadahealthdistrict.org/programs/emergency-medical-services-trauma-system/receiving-hospitals-and-alternate-destinations/) from September 22 and November 10, 2026. It lists 16 hospitals and 27 alternates. Check current eligibility, diversion, communications, trauma catchment and receiving arrangements. The optional north-up map and GPS sort use approximate campus coordinates for 40 sites. The other three remain searchable and navigable by address. Straight-line distances are not driving times. Apple Maps and Google Maps receive the selected address when opened. The browser requests a one-time position only when asked and clears it when hidden or closed. Location is not saved in the record. **Use in handoff draft** copies only a facility name and public code to an editable draft.
- **Tools** links the existing GCS, RASS, Apgar, RACE, NIHSS, mental status, calculator and resuscitation workspaces. The adult stroke shortcut recomputes a complete RACE score and requires glucose confirmation per p. 63 before offering a facility filter. It never activates an alert or selects a destination. Conversion, gravity drip and credential tools are separate from documentation. Calendar alerts depend on the calendar app and the imported event.
- Favorites, provider preference and credentials are stored locally outside encounter backups. Optional access notes use a different random salt and IV per save, Web Crypto PBKDF2-HMAC-SHA-256 with 600,000 iterations and AES-256-GCM bound to the facility. Supply a strong, unique passphrase. No default codes, sync or passphrase recovery. Only use approved devices, information and storage practices. The app shares a browser origin with other sites on the same Pages host. Do not store patient identifiers or secrets your agency prohibits. Removing browser data or using the full reset erases local guide data including the imported manual.
- Location credits include [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), GeoNames via Mapcarta and per-site sources in the directory. Maps, lists and protocols are dated snapshots. No live transport feed or automatic policy synchronization is connected.

This is an independent evaluation build. Clinical and operational validation remain outstanding. Check the current authorized source and medical direction before acting on any reference. Run **node --test tests/*.test.mjs** to exercise the automated checks. The offline shell includes the index, directory, map, dose and field tools, with no clinical records or private notes in the static cache.

## Live findings and differential update (December 1, 2026)

**Assessment → Findings & differential** now opens a live review panel. Search 98 findings, filter by category or selected observations, and explicitly choose **Present, Absent, Uncertain, or Clear**. The possible-differential list updates immediately. The Workup, Vitals, score, and reassessment sheets also show a compact summary with a direct return to the findings panel.

Each possibility shows its related observations, source records, explicitly absent and uncertain findings, and information not yet assessed. **Add to differential** creates a linked **Under evaluation** clinical problem; selecting an existing problem reopens it. It does not assign a diagnosis, mark an investigation reviewed, or record treatment. Finding choices and notes autosave as drafts; **Record findings** adds a distinct timeline snapshot. Clearing the selection and recording it resets the current structured selection without removing earlier records or their audit history.

The panel combines the latest recorded structured findings, selected primary-survey observations, documented encounter scope, and limited adult vital-sign associations. Source times remain visible, corrections and voided records are respected, and newer measurements or explicit circulation changes supersede stale automatic associations. Free-text history and other test results remain visible as context but are not automatically interpreted as positive or negative findings. Reference and workflow chapters are excluded from addable problems, and infant-specific associations do not appear automatically in adult encounters.

The broad list is ordered by distinct related observations from the existing clinical reference associations. **This order is not a calibrated probability ranking.** Unknown findings remain unknown, absent findings do not exclude disease, and the catalogue is not an exhaustive differential. Serial observations and correlated signs are not multiplied into likelihood ratios.

### Source-specific Bayesian calculations

Two optional models calculate a conditional post-test probability using **pretest odds × one applicable likelihood ratio**:

- **Large-vessel occlusion · RACE:** [Pérez de la Ossa et al., Stroke 2014](https://pubmed.ncbi.nlm.nih.gov/24281224/), using the complete current RACE examination and its published ≥5 threshold. This estimates LVO within the study context, not the probability of any stroke.
- **Acute heart failure · BNP:** [Maisel et al., NEJM 2002](https://www.nejm.org/doi/abs/10.1056/NEJMoa020233), using the study's single BNP cutoff of 100 pg/mL in the applicable adult acute-dyspnea population. It does not interpret NT-proBNP or infer a result from prose or incompatible units.

Both require a clinician-entered pretest probability and explicit study-context confirmation. No default prevalence is supplied. A newer incomplete or invalid source blocks reuse of an older complete result. The numerical models withhold estimates in pediatric, neonatal, and obstetric scopes. The model cards contain population limits, study links, source measurements, and calculation details. Very small or large results are displayed as **<0.1%** or **>99.9%**, avoiding rounded certainty.

### Persistence and review

Draft findings and model settings survive local reloads, editable backups, and encounter archives. New encounters reset them. Unrecorded findings appear in unfinished documentation and the full audit PDF; clinical exports retain recorded findings and explicitly selected differential records. Editing a recorded finding's prose invalidates its corresponding structured snapshot so the panel cannot silently continue using contradictory selections. Re-record the revised finding choices to restore structured reasoning.

Offline shell **v54** includes the differential engine, model sources, tap controls, and shared sheet styling. Use **Save drafts & update** when offered. The update retains the existing eight-tool right rail, quick procedure sheets, documented-weight medication shortcuts, per-lead ECG multi-select controls, NIHSS/Apgar tap forms, and Operations documentation.

## Operations, Procedures and assessment taps (December 1, 2026)

The right rail now has eight direct tools: **Timeline, Workup, Assessment, Meds, Procedures, Operations, Record and Resus**. Procedures is the renamed treatment catalogue; existing worksheet IDs, events and the internal Management route remain compatible. Operations has the 13 requested protocol topics, plus **Policy variance / medical control** and **Controlled substance reconciliation**. Each opens one timeline worksheet in compact quick entry; timeline selection opens full details. New sheets contain no assumed decision, order, actual time, witness, notification or performed care.

NIHSS uses large score-and-description tiles, explicit clearing and a next-unscored jump. Apgar has a dedicated Assessment page with five 0/1/2 components and explicit assessment intervals. New examinations remain blank, individual time-point records remain separate, and incomplete or untestable components do not generate a complete total. The timeline names the Apgar interval beside its score.

Policy records can be opened directly from a procedure or medication and retain links to that source event. The quick variance form captures situation, actual-action status, medical-control status and a factual account. Full details include the policy/version, usual requirement, alternatives, physician/order/read-back details, explicit extraordinary-care acknowledgements, repeatable contact attempts, actual action and patient response, notification times, official report references and follow-up. An unfulfilled order has its own documentation path. No choice grants permission, expands scope, contacts a clinician or submits a report.

Controlled-substance reconciliation records the actual in-person transaction, witness and vial checks, explicitly entered mL quantities, disposal, timing, official ePCR/signature and tracking-system entries, discrepancies and clinical/operations review. Arithmetic is shown only for explicitly entered comparable volumes. A typed witness name is neither a signature nor digital witnessing. Saved documentation can remain incomplete; contextual gaps and pending follow-up remain visible even after the worksheet is marked complete.

### Reviewed policy sources

- Supplied MedicWest Clinical Policy and Procedure Manual, effective **April 6, 2015**: scope (PDF pp. 37–38), medical direction (44), CCT consultation (13–14), narrative/addenda and outage documentation (20–23), DNR/restraint consultation (45–48), and psychiatric transfer escalation (55). Dated eligibility criteria are not applied automatically.
- Supplied AMR / MedicWest controlled-substance policy and procedure, **no effective date visible**: official documentation (p. 1), face-to-face witnessed waste and discrepancy escalation (p. 3), witness signature, tracking and coordinated review (p. 4). Scan metadata is not treated as an effective date. Source PDFs and signatures are not included in the public app.
- [SNHD Emergency Medical Care Protocols](https://media.southernnevadahealthdistrict.org/download/ems/ems-protocol-manual.pdf#page=5), effective **July 1, 2026**, foreword p. 5: physician-directed extraordinary care and orders that cannot be carried out. The [official index](https://www.southernnevadahealthdistrict.org/programs/emergency-medical-services-trauma-system/regulations-manuals-protocols/) was checked December 1, 2026. Each Operations sheet links to its specific protocol page; these links require internet.
- [SNHD Protocol Deviation Form](https://media.southernnevadahealthdistrict.org/download/ems/2021/20210713-protocol-deviation-form.pdf): separate factual description of the deviation and its reason, physician-contact timing and official incident/crew references. The app does not replace or submit this form.

Operations has its own timeline filter, source-labelled handoff/PDF entries and unfinished-documentation tracking. All edits use the existing append-only correction history and raw-draft recovery. Offline shell **v53** includes these modules and light/night styling; use **Save drafts & update** when offered.

## Compact treatment entry and ECG lead findings (December 1, 2026)

New treatment worksheets open in **Quick entry**, with only the key fields and an initial blank attempt, delivery, pacing observation or ECG recording ready when that procedure uses a series. The blank row carries only its identifier. All other details remain under a collapsed section; **Full details** and opening the event from the timeline expose the fuller editor. **Done** saves the current entry and returns to the timeline without asserting performed care or marking partial documentation complete. Both views use the same event, scalar fields, row identities, drafts and audit history.

Procedure medication tiles use the current documented encounter weight and its Measured/Estimated basis. A single tap adds a separate incomplete linked medication event and stays on the quick sheet. The event's **Details** button and the timeline open its full editor. Existing medication weight snapshots never change when the patient weight is updated. Uncommitted weight edits remain separate from the documented weight; missing-weight continuation retains the selected drug and procedure.

Each ECG recording includes a 3 × 4 lead grid. Tap any of I, II, III, aVR, aVL, aVF or V1–V6 to select multiple ST, T-wave, QRS or other descriptive findings. The panel stays open for multiple choices; each lead shows its findings and count. Custom wording, separate recordings and per-lead findings persist in both views, backups and PDFs. Empty leads remain unrecorded and no interpretation is inferred.

The procedure catalogue includes cervical stabilization, all three electrical therapies, endotracheal intubation, extraglottic airway, first-response evaluation/release, hemorrhage control, medication administration, needle cricothyrotomy, needle thoracostomy, NIPPV, patient restraint, tracheostomy tube replacement, traction splint, vagal maneuvers and vascular access. Existing general procedure, support, ECG, planning and note worksheets remain available. Offline shell **v51** includes the complete update.

## Procedure touch controls and dark mode (December 1, 2026)

Intubation and electrical-therapy worksheets use large selectable options for common equipment, techniques, preparation, confirmation findings, rhythms, pad positions and response documentation. Single-choice fields toggle one option; checklists support multiple explicit selections. Optional number buttons fill the selected device setting while retaining direct numeric entry. No option or setting is selected by opening a worksheet. Custom and earlier free text remain editable and survive checklist changes. The same shortcuts are available in the earlier Airway & breathing and Electrical therapy record editors.

Procedure medication cards open separate, incomplete medication records and keep links to their originating worksheet. The medication editor returns to that same procedure, and already recorded medications can be linked through selectable cards. Weight and its Measured/Estimated basis remain required for creating a medication event. Selecting a drug supplies no administration status, actual dose, route or administration time.

Record and Resus now use the dark palette throughout narrative cards, quick-action panels, disclosures, device guidance and timers. Selected, active, due and disabled states retain readable text and explicit status cues. Offline shell v49 includes the controls and medication workflow; use **Save drafts & update** when offered.

## Optional ICD-10 differentials (December 1, 2026)

**Workup → Differentials** combines a freely typed problem with optional ICD-10 suggestions. Enter two or more letters, diagnosis words in any order, or a code with or without its decimal. Selecting a match attaches the source code, description, and catalogue version without changing clinical status or the clinician's wording. An exact code query expands into its supplied description. Suggestions never select themselves on blur or Enter without an explicitly highlighted result. No match, a dismissed list, or a failed catalogue load still permits recording free text.

Removing a code retains the differential. Editing its wording clears the attached code before autosave to prevent stale associations. Recorded differentials appear below the entry form; **Update** opens the same live timeline record, preserving findings, rationale, source links, attribution, original time, and a separate new-entry draft. The correction dialog for these records handles event time and removal; clinical fields are edited on the live sheet. Timeline search, handoff, clinical PDFs, full audit PDFs, and editable backups retain the optional code and its source snapshot.

The catalogue contains **74,114 selectable entries** extracted from the supplied workbook's active **Valid ICD10 FY2027 & NF Exclude** sheet. The companion Numbers document identifies the same FY2027 table layout. The importer excludes historical change sheets and the **NOINJ** reporting sentinel, preserves supplied descriptions and NF EXCL flags, and uses the short description for seven missing long descriptions. NF EXCL flags do not filter clinical suggestions. This is the supplied **Section 111 reporting list**, which is not the complete ICD-10-CM catalogue; absence from this list does not invalidate a free-text differential. [CMS source scope](https://www.cms.gov/medicare/coordination-benefits-recovery/overview/icd-code-lists).

`data/icd10/manifest.json` records the input checksum, source sheet, import decisions, and per-part checksums. `scripts/extract-icd10.py` rebuilds the data from the supplied XLSX using Python's standard library. The optional search loads locally on demand, never sends search text to a server, and is included in offline shell v49. Wait for **Offline ready** after updating to use code lookup without a connection.

## Current touch workflow (November 30, 2026)

The right rail contains seven direct tools: **Timeline, Workup, Assessment, Meds, Treatment, Record, and Resus**. Section shortcuts live at the top of the relevant sheet. Assessment has separate pages for **Vitals, NIHSS, RACE, MSE, GCS, RASS, Reassessment, and Trends**; there is no separate Recheck tool. Workup contains history, examination, tests, and clinical problems. Record has top shortcuts for overview, encounter details, narrative, disposition, handoff, unfinished work, debrief, and export.

**Meds** opens the shared weight setup and compact medication library, with the dose calculator available at the top. Selecting a medication card creates its pending timeline event; selecting that event opens its continuous medication sheet. Pins keep selected cards at the top in a stable user-chosen order. The existing weight snapshot, explicit administration status, and audit behavior are retained.

**Treatment** groups direct worksheet cards under **Cardiac, Airway, Trauma, Access, and Other**, with category shortcuts at the top. Cardiac includes **Defibrillation, Synchronized cardioversion, Transcutaneous pacing, and 12-lead ECG**. Airway includes **Intubation, Oxygen/ventilation, and Supraglottic airway**. Trauma includes **Needle decompression (chest dart), Hemorrhage control, and Splinting / stabilization**. Vascular access, general Procedure, Management plan, and Note remain available. Selecting a new worksheet card creates one timeline entry and opens its live editor; the In progress list reopens an existing worksheet. Each procedure has its own section shortcuts.

Treatment fields save as they are edited. Raw drafts persist immediately; validated changes are applied through audit corrections after a short pause or when leaving a field. Navigation, backgrounding, and export flush pending changes. Original worksheet timestamps and creator snapshots remain intact; actual care time and operator are optional, separate fields. **Complete documentation** changes only documentation status. Care status remains **Not recorded** unless explicitly entered. Completed worksheets can be reopened for amendment, including after encounter closure; starting a new worksheet requires an open encounter. Removing a worksheet preserves the original and correction history in the PDF audit.

Unfinished treatment worksheets appear with other pending entries. Saved treatment drafts from the previous layout remain available in a recovery section until recorded. Clinical PDF export includes the latest validated fields and unresolved documentation. Full audit export additionally includes original records, corrections, and clearly labelled unrecorded drafts. Both distinguish record creation from actual care time.

The rail's **Night mode / Light mode** switch changes appearance without rebuilding the open form. Initial appearance follows the device preference; an explicit selection persists across reloads and new encounters. Distinct tool colors, selected-state markers, visible labels, touch-sized controls, safe-area spacing, and horizontally scrollable section shortcuts support tablet use. The save indicator stays in its saving state until the latest queued snapshot is written. Offline shell v49 includes all workflow modules and the optional ICD-10 catalogue. Subsequent releases offer **Save drafts & update**; the current form is saved before activation and reload.

## Continuous record and recovery update (November 30, 2026)

Medication and recorded Workup entries open continuous editors. Valid edits create audit amendments; incomplete numeric or time inputs remain recoverable raw drafts with errors beside the affected field. Vitals amendments persist separately from a new unsubmitted vital set. The shared unfinished list includes recorded omissions, saved forms, selected focused findings, unreviewed handoff wording, and requested/collected/unreviewed investigations. Closing or exporting uses that same list and permits an explicit reason for leaving documentation incomplete.

Treatment sheets adapt their core fields to the selected support method. Additional fields retain populated values and show counts. Attempts and reassessments append independent rows with optional time, attribution, device and result; earlier scalar records remain available. Source links connect medication, vital and investigation records without copying or re-timestamping their facts. Reassess opens a linked draft requiring an explicit record action.

Timeline filters and search preserve state when returning from an editor. The first 100 matching events are rendered, with deliberate access to older matches. Internal identifiers and revision metadata sit under Record history. Trends plot only measured numeric points in their recorded units, show gaps, and use explicitly recorded care times for new intervention markers. New untimed measurements and administrations remain unplaced; legacy time interpretation is retained.

Record offers a factual handoff with source links, editable wording and explicit review before recording. Clinical, handoff and full-audit PDFs serve separate review needs. Dictation requires explicit Start/Stop, appends final words to drafts only, and never records a clinical event; browser speech support and connectivity vary. Unsupported browsers show native keyboard-dictation guidance.

Effective events are projected with a single correction lookup pass. Pending IndexedDB writes coalesce to the newest snapshot, and link pickers render selected records plus 40 recent or matching sources. Full audit data is retained. Active CPR uses a compact status outside the dedicated Resus tool.

## Expanded Treatment worksheets (November 30, 2026)

New procedure sheets retain the same immediate raw-draft saving, audited amendments, original creation time, optional actual care time, linked records, explicit documentation completion and closed-encounter guards. Opening a worksheet or adding a repeated row supplies no performed-care assertion, device setting, successful result or actual time.

Defibrillation and synchronized cardioversion have individual **Deliveries** with actual time, delivery status, delivered energy, rhythm/pulse observations and response. Synchronization is recorded separately for each cardioversion delivery. Pacing has **Pacing observations** for starts, adjustments, stops and reassessments, with separate electrical and mechanical capture findings. ECG has **ECG recordings** for acquisition, lead configuration, tracing quality, computer and clinician interpretations, review and transmission. Acquisition, interpretation and transmission remain separate documented facts. ECG remains available in Treatment and appears under Assessments in the timeline and Investigations in handoff.

Needle decompression and supraglottic airway use procedure-specific attempts. Chest dart documentation retains the actual side, site, device, air-release observation and subsequent response without suggesting a site or equipment size. Hemorrhage applications retain each device/material and its own application time. Splinting records pre/post distal neurovascular observations without defaulting to normal findings. Earlier generic and combined procedure descriptions are retained unchanged.

Trend markers use explicit actual intervention times. Empty, uncertain or not-delivered shock rows do not establish a delivered shock, and ECG acquisition is not a treatment-effect marker. New delivered shock or applied pacing actions invalidate older rhythm-specific prompts. Delivered cardioversion preceding a current rhythm assessment satisfies the prior-cardioversion check; unreliable treatment times withhold rhythm-specific energy prompting until reviewed. These checks do not create duplicate events or select settings.

The field structure was reviewed against NEMSIS procedure/ECG documentation and current AHA distinctions. It does not constitute ePCR conformance or clinical validation. References: [NEMSIS procedure elements](https://nemsis.org/media/nemsis_v3/release-3.5.0/DataDictionary/APIs/EMSDataSetAPI/eProcedures_v3_xsd.html), [NEMSIS ECG observations](https://nemsis.org/media/nemsis_v3/release-3.5.0/DataDictionary/APIs/EMSDataSetAPI/eVitals_v3_xsd.html), and [AHA 2025 Adult Advanced Life Support](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-advanced-life-support/).

## Dedicated Assessment pages (November 30, 2026)

The top Assessment navigation opens separate pages for NIHSS, RACE, mental status examination (MSE), GCS, and RASS. Each has an independent saved draft, explicit Record action, assessment time, limitations, source links, performer and linked records. Selecting a page does not create an event. Selecting a recorded assessment in the timeline reopens its own page; edits create audit corrections while preserving the original record time and snapshots. New assessments start blank without carrying previous findings forward.

NIHSS records its 15 component scores; only a complete numeric examination produces a total. Permitted untestable entries require a reason and do not become zero. RACE records facial, arm, leg and head/gaze findings and exactly one cortical branch selected by motor laterality. Contradictory no-motor-impairment entries do not produce a complete score. GCS retains eye, verbal and motor components; NT prevents a summed total. RASS retains its explicit observed value. MSE is descriptive, separates reported mood from observed affect, and has no numeric total or MMSE substitution. Completion labels describe the entered documentation, not independently verified performance of care.

Fresh vital sets now focus on physiological measurements. Existing neurological and stroke fields remain editable under **Earlier neurological / stroke entries** on their original vital sets; older raw drafts and total-only records are preserved. No legacy score is moved to a new assessment time.

Structured assessment events appear in the Assessments timeline filter and relevant unfinished review. Handoff retains the latest explicitly timed examination of each type and labels untimed records separately. Score trends use each assessment’s explicit time and never place an untimed assessment at its record-creation time. Existing Vitals data and units retain their prior meaning. Clinical, handoff and full-audit exports include the source records, and editable backups retain drafts and amendments.

Scoring descriptions link to the original NINDS NIHSS materials, RACE creators and NJ EMS instructions, Glasgow Coma Scale guidance, and VCU RASS table. MSE domains link to APA and Royal Children’s Hospital guidance. NIHSS stimulus cards remain available through the official source link; they are not substituted with generated content. The tools remain subject to the clinical scope and validation limits below.

## Clinical scope

This is a testing build, not a clinically validated medical device or an AHA-endorsed product. Adult and pediatric references are independently implemented summaries of the linked 2025 AHA / AHA-AAP sources in `clinical.mjs`. The original arrest calculator/timer mode does not implement neonatal resuscitation at birth; the clinical library includes educational neonatal references, which are not a dedicated neonatal resuscitation engine. Cause-specific medicines remain protocol-specific rather than receiving invented universal doses.

Dose and energy calculations are references, never automatic orders or administrations. Enter actual medication status, dose, units, route, concentration and volume. The device clock supplies event times. The app cannot detect clinical state or verify entered values against the patient.

## Offline and privacy behavior

Load the app online and wait for **Offline ready**. The app then works without internet, including PDF export. Source links require internet. Browser storage eviction can remove the cached app. No patient identifier fields are provided. Free-text entries must remain non-identifying; the app cannot guarantee their contents.

Recorded run data, inline drafts, team roster and display preferences are autosaved in IndexedDB on this device. Reopening restores the saved encounter. New runs retain roster and display preferences but clear clinical data and weight. Storage failures and conflicting tabs show the save failure. Raw edits remain available in memory for an editable backup or PDF export. Saved clinical dialog drafts, medication amendments, vital amendments, treatment edits, focused findings, narrative and handoff wording are recoverable through **Unfinished work**. Clearing browser data or browser eviction can remove the local copy. Timers are foreground visual reminders; device sleep or browser suspension can delay display. Wake lock is requested where supported.

## Local development

Serve the repository root on localhost with a static server. JavaScript modules and service workers require HTTP localhost or HTTPS, not a file URL. No installation or build step is required. PDF-LIB is vendored with its license, avoiding an online dependency at runtime.

## Validation

Automated checks cover the medication catalog, dose/volume and infusion arithmetic, unit boundaries, calculation-to-record handoff, saved-state/reset behavior, offline shell coverage, diagnostic content and real PDF output. Automated interaction tests use a small DOM adapter and do not validate tablet layout or touch-keyboard behavior. Real tablet Safari and Android browser evaluation and independent clinical validation remain necessary before live care.

The optional section-navigation WebMCP interface is feature-detected. Native WebMCP was unavailable in the local test browser; that optional interface could not be validated in a supported context.

## Quick logging and team attribution (v1.1)

CPR start, pause, resume and stop, ROSC, rearrest and compressor changes log at the tap time. Optional details can be added from the confirmation strip or timeline without changing that timestamp. Undo records an audit-preserving void and restores the effective timer state.

Add staff names / initials with colors under Add team. Select the person who performed the action in the persistent team strip; each form can override the performer for that entry. The recorder remains separate. Event names and colors are snapshots, so renaming or removing a teammate does not rewrite historical attribution. The PDF includes the roster, color markers, names and amendment history. Roster and recorded run data survive reload in the same browser profile.

The service worker stages future releases and offers an explicit save-and-update action. A one-time migration from older shells enables that update interface. Wait for Saved on this device before leaving an encounter.

## Rapid entry update

The live screen logs common events in one or two taps. Any event starts a run without mandatory setup. Rhythm, airway, access, and medication choices log on selection. Full forms remain available under Full forms & assessments. Finish details lists quick entries needing review; later details preserve event timestamps and performer snapshots. Unknown medication doses are excluded from totals and explicitly flagged in the PDF.

## Hot medication presets

The Epinephrine timer card and the three hot medication buttons open explicit dose-and-route selections before recording. Selecting one records a single administered cardiac-arrest bolus, timestamp, performer snapshot, preset source and any weight calculation. Closing the picker records nothing. Further details are optional; different doses/routes use the full entry form.

Adult presets from user-supplied Meds.pdf (pages 1, 2, 4): epinephrine 1 mg IV or IO using 0.1 mg/mL; amiodarone 300 or 150 mg IV or IO; lidocaine 1 or 0.5 mg/kg IV or IO. Weight-dependent choices require a weight and measured/estimated basis. They display calculated mg, not just mg/kg. There is no automatic dose sequencing or repeat-dose recommendation.

Pediatric arrest presets use 2025 AHA PALS: epinephrine 0.01 mg/kg capped at 1 mg; amiodarone 5 mg/kg capped at 300 mg first / 150 mg subsequent; lidocaine 1 mg/kg. Adult fixed doses never appear in pediatric mode. This does not represent independent clinical validation of the full user-provided medication document.

Sources checked: https://cpr.heart.org/-/media/CPR-Files/CPR-Guidelines-Files/2025-Accessible/Algorithm-ACLS-CA-LngDscrp-250725-Ed.pdf and https://cpr.heart.org/-/media/CPR-Files/CPR-Guidelines-Files/2025-Accessible/Algorithm-PALS-CA-LngDscrp-250729-Ed.pdf

## Clear everything

**Clear all local encounters and preferences** lives under Record → Export → Advanced data management and requires an acknowledgement checkbox and a final erase action. It atomically clears the active encounter and local archives; already-downloaded files remain. **Archive & start new** preserves the prior encounter instead. Up to 20 archives are retained; reaching the cap never silently removes an older encounter. Restoration archives the current encounter first. Versioned JSON backups preserve editable records, corrections, drafts and preferences; imports validate the file and archive the current encounter before replacing it. Local archives remain subject to browser storage eviction, so an external backup is the durable recovery copy.

## All-medication weight references

Patient weight now populates every medication in the existing 53-item menu, with a searchable alphabetized list. Weight-based references recalculate after a valid weight and measured/estimated basis are entered; fixed doses remain visible. Invalid or incomplete edits suppress the previous calculation. Adult/pediatric mode, indication, route, dose ceilings and source are carried separately. An entered weight never records an administration. Choosing a reference opens medication documentation with an explicit status/route/save step; ranges require entering the actual dose. Previously recorded doses and their source/weight snapshots are not rewritten.

SNHD July 1, 2026 protocols are the primary reference (page links are embedded). January 21, 2026 Drug Cards supplement medicines outside that formulary and are labeled supplemental. Entries requiring a prescription, age/condition selection, product preparation or a missing dose remain visible with a confirmation message. The list is not a claim that every listed medicine is authorized by SNHD. Existing three-drug arrest shortcuts remain unchanged.

Run `node --test tests/med-catalog.test.mjs` for calculation and catalog checks.


## Diagnostics (October 12, 2026)

Open **Diagnostics** in the left navigation. The 34 pathways are alphabetized and searchable by a finding, condition, investigation or treatment. Presenting-problem filters narrow the reference without scoring a patient or selecting a diagnosis. **First pass** starts with observation, immediate threats and a focused bedside examination. **Tools** groups examination techniques and equipment into no equipment, basic bedside, and advanced/definitive capabilities.

Every pathway includes mechanism, urgent action triggers, specific bedside actions with interpretation and limitations, simple tools, differential diagnoses, targeted/definitive tests and timing, immediate treatment, definitive treatment and destination, advanced tools, reassessment, pediatric/pregnancy considerations and source links. Bedside assessment, basic tools, immediate care and reassessment are expanded initially. Definitive care remains visible as named sections, with **Jump to section** and **Expand all** controls.

Coverage includes cardiopulmonary emergencies, traumatic hemorrhage and regional injury, stroke/seizures and altered mental status, metabolic/toxicologic causes, abdominal and gastrointestinal emergencies, pregnancy/postpartum emergencies, and pediatric respiratory failure/shock. It is a focused resuscitation reference, not an exhaustive diagnostic textbook. Drug administration continues through the existing medication workflow and protocol references.

**Document assessment** opens a deliberate entry form with the reviewed pathway and reference version only. Diagnosis, findings, test results, care and response are never generated from browsing. Assessment status starts as **Not assessed**. Submitted entries use the existing timestamp, performer, local save, correction and PDF timeline behavior. Actual medication/procedure delivery is documented in Interventions. Searching, opening a pathway, changing a filter or following a section link records no clinical event. Unsubmitted modal text follows the existing unsaved-modal behavior. A new run clears diagnostic entries and the diagnostic browsing state.

All diagnostic modules and styles are in the fixed offline shell. Reading pathways and searching work after successful precaching; external source documents require internet. The update does not reload an open run automatically.

Run `node --test tests/*.test.mjs` for medication calculations, diagnostic content/search, explicit-entry defaults, session/reset behavior, service-worker asset coverage, PDF fields, and UI interaction regression checks. The UI tests use a small DOM adapter, not a full browser. This update was checked without browser-based visual/layout QA; real-device review and independent clinical validation remain necessary.

## Medication calculator (October 12, 2026)

Open **Medication calculator** in the sidebar. Select a catalog medication or enter another medication name. Enter the selected order, its units and whether it is per kilogram. The calculator uses the shared patient weight and its measured/estimated basis. Weight edits in this section require **Use patient weight** before a weight-based result or record handoff; navigating away does not silently apply that draft.

Enter concentration as an amount of drug in a **final total preparation volume**. For a concentration already expressed per mL, enter a final volume of 1 mL. The supplied drug/preparation label determines the concentration. No concentration is inferred from a drug name, percent strength, ratio, catalog entry or amount of diluent added. Order and concentration must refer to the same substance basis, including salt versus elemental amounts where applicable.

Supported calculations:

- **Bolus:** fixed or per-kg amount to calculated mL.
- **Continuous infusion:** fixed or per-kg amount per minute or hour to calculated mL/hour.
- **Timed infusion:** a total fixed or per-kg amount over an explicitly entered number of minutes to total mL and mL/hour.
- **Volume orders:** mL or mL/kg, including timed or continuous volume rates, without an unnecessary drug-concentration conversion.

The calculation supports g, mg and micrograms with explicit mass conversion. Units, mEq and mmol require matching order and concentration units; the calculator does not convert them to mass or to each other. Invalid inputs suppress the result. Calculations retain numeric precision internally, show their arithmetic and avoid displaying a positive tiny result as zero. The entered order is not automatically capped or rounded to syringe/pump increments. No clinical dose limits are evaluated for that order. Confirm the appropriate dosing weight (actual, ideal or adjusted), indication, route, limits and equipment precision.

The selected medication's existing SNHD-first references remain available beside the calculator with indication, route, formulas, limits, notes and sources. They are reference information, separate from the entered order. No range endpoint, clinical dose or administration duration is selected automatically.

**Review medication record** opens the existing medication form with the ordered dose and confirmed concentration. Status, actual administered dose/rate, administered volume and route still require explicit entry. Saving can record Ordered, Prepared, Administered or Withheld as selected. A matching calculation snapshot retains the order, preparation amount/final volume, weight used, arithmetic and calculated output in the event and PDF. Changing its drug, order, preparation, delivery or used weight detaches the old result. Calculation alone creates no medication event, changes no administration total and starts no medication timer. Infusion rates are never summed as total administered amounts.

Changing the medication in either the calculator or full medication form clears the preceding drug's order/preparation/administration inputs. Calculator drafts autosave with the current run and clear on a new run. The v30 offline shell includes the calculator modules and styles; source links still require an internet connection.

Method and medication-safety references:

- [FDA: strength and unit notation](https://www.fda.gov/drugs/electronic-drug-registration-and-listing-system-edrls/strength-conversion-drug-listing)
- [FDA: infusion-pump verification](https://www.fda.gov/medical-devices/infusion-pumps/infusion-pump-risk-reduction-strategies-clinicians)
- [ISMP Canada: final preparation volume and overfill](https://www.ismp-canada.org/download/safetyBulletins/2013/ISMPCSB2013-07_ManagingOverfillIntravenousMedications.pdf)

## Integrated assessment (November 30, 2026; draft educational feature)
New runs default to the **Assessment** view within Diagnostics; the original 34 pathways, First pass and Tools remain available. Select multiple presentation branches and explicitly mark findings present, absent, uncertain, or not assessed. Related references are unranked educational links, not a diagnosis or exclusion rule. Latest logged vitals are displayed read-only, with their recorded timestamp. Review / document opens the existing diagnostic assessment form; only explicit submission creates a clinical event. New runs clear the assessment draft. Existing diagnostics and medication workflows are retained.

All 219 chapter titles are bundled. Import the supplied `Resus_Record_Clinical_Reference_Pack.json` in Assessment to open the extracted textbook and assessment pages inline. Reference data is stored in a separate local IndexedDB store, never uploaded, persists across runs, and is explicitly removable from Assessment. If storage fails it remains available for the current session only. The pack contains text, not the original diagrams or table layout. The original PDF is the source for those. The service worker caches the assessment modules. Clinical data is not cached as a static asset. This draft is not independently clinically validated, does not calculate probabilities or issue orders, and must not replace authorized protocol or clinician judgment. Real-device and complete app regression testing are required before clinical use.

## Clinical Workstation rework (November 30, 2026)
- New encounters open Overview. The normal navigation follows patient history, primary survey, focused assessment, physical examination, physiology/vitals, investigations, clinical problems, management, reassessment, and record/handoff. Existing medication, procedure, record and audit workflows are retained.
- The same event log supports five new types: Patient history, Primary survey, Clinical problem, Management plan, and Clinical reassessment. Each requires an explicit clinician submission. Current problem labels are clinician-entered and updates are grouped by exact case-insensitive name. No automatically inferred diagnosis or treatment.
- The latest **single** documented vital set is displayed without filling missing values from older sets; serial measurements are shown in Reassessment and Vitals. Time, oxygen support and measurement source remain explicit. Plans and delivered care are separate.
- Resuscitation controls are shown in the dedicated workspace or whenever CPR is active/paused. The original arrest mode, causes, post-ROSC and reference screens remain accessible. Existing IndexedDB schema, event names, corrections and medication calculations are preserved. A legacy non-arrest Interventions tab migrates to Overview on resume. Specialty scope labels describe context; they do not automatically change clinical decisions or implement new specialty engines.
- All 219 chapter texts, 25 assessment pages, and 92 supporting pages (362 source pages total) are bundled in 16 versioned static JSON assets. No manual import is necessary. Optional local reference overrides can be reset to the bundled version. The built-in educational text is publicly distributed with the app; no encounter data is included. Original diagram/table formatting is not preserved. The service worker caches the entire library along with the app. Wait for Offline ready before disconnecting.
- Evaluation build only. The library uses the July 2026 SNHD baseline, not independently audited or reconciled against subsequent amendments; current authorized protocols take precedence. No automated disease scoring, orders, administrations or confirmation of patient state. Real device and independent clinical validation are required before clinical reliance.

## Touch-first workflow
- New encounters open focused assessment, without a permanent product header or sidebar. Existing encounters resume without the extra resume/new chooser. The encounter context, last recorded vital set, and seven bottom-dock actions remain accessible.
- History, primary survey, and reassessment can be drafted inline. Select a presenting-problem shortcut, tap explicit finding states, and use Record findings. This records only the chosen observations with a timestamp and leaves diagnosis unassigned. Reference inspection does not log an event. Duplicate saves of an unchanged observation snapshot require a separate repeat action.
- Vital entry and treatment actions open temporary sheets, leaving the active assessment intact. The timeline is an in-place overlay. Returning from another workspace restores its last scroll position during the current session.
- Clinical reference chapters have a separate reader pane/drawer; changing an observation updates the matching list without replacing the observation controls. Alternative references remain accessible and are not ranked.
- The existing event schema, corrections, medication calculation, local storage and offline bundled reference are retained. The additional inline drafts are local, not recorded events. No clinical inference or prescription is generated.

## Partial medication records
- To record a new medication entry, only a positive patient weight in kg (up to 500 kg) and an explicit Measured or Estimated basis are required. The encounter weight/basis are reused if known. No drug, dose, route, delivery, or administration status is inferred from blank fields. Document delivered care without delaying indicated treatment.
- Record immediately and finish later from the timeline or Finish pending entries. Amendments preserve the original timestamp and weight snapshot; later weight changes do not recalculate previously recorded medication data. Partial amendments can be saved independently.
- The arrest preset flow also requires weight and basis, including fixed adult doses, and supports an explicit Record given / details later action. Calculator and catalog reference values are not automatically recorded as actual administered doses.
- Unknown or insufficiently documented administrations do not contribute to dose totals; pending entries still appear in the clinical record and PDF. This is documentation, not a validated prescribing or decision-support system.

## Continuous sheets and timeline
- The home screen is a chronological encounter timeline (newest first), with the full summary and measurement time on each expandable entry. The persistent vital strip and horizontal dock have been removed.
- The fixed right-hand rail opens Timeline, Assessment, Vitals, Medication, Treatment, Reassessment, Resuscitation, and More. Assessment combines primary survey, history, focused examination/reference, body examination, investigations, and clinical problem entry in one scrollable workspace. Treatment combines airway/respiratory care, access/procedures, management plans, and notes. Each section records its own explicitly submitted event.
- Vitals is one continuous form including circulation, ventilation, temperature, glucose, neurological findings, GCS, stroke scores, and measurement details. New sets append a timestamped Vitals event. Open a recorded vital set from the timeline to amend it using the same form; the amendment retains the original time and audit entry. No unmeasured values are carried forward.
- Medication opens a single continuous entry sheet and retains the partial-entry rules: valid kg and Measured/Estimated basis are required, while other details may remain unknown. Unsubmitted new-entry drafts are saved locally across sheet changes. A saved medication or vital set returns to the timeline. Legacy reference, calculator, resuscitation and correction dialogs remain available.
- This is still an evaluation build. Existing saved encounters and event schema are preserved; no inferred diagnoses, orders, or administrations are generated. Real-device/browser and clinical validation remain required.

## Nested worksheet rail
The More menu is replaced by expandable Assessment, Vitals, Meds, Treatment, Reassessment, Record and Resus groups. Subsections jump to the relevant area of a continuous worksheet without rebuilding the active sheet. Encounter overview, setup, narrative, disposition, pending records, debrief and export are gathered in Record. Medication library and calculator remain dedicated tools within Meds. Existing storage and explicit event submission are unchanged.


## Medication cards and timeline editing (November 30, 2026)
- **Meds** now opens the shared **Weight / library** setup. Enter weight and its Measured/Estimated basis once. Search the compact medication cards; dose references expand within each card.
- **Add event** immediately records one pending medication event at the tap time, with the named medication, performer, mode and weight snapshot. It keeps the library open and preserves the search so several medications can be logged quickly. The action does not assume administration status, dose, route, delivery or indication. An unnamed medication/fluid card supports documentation when the name is not yet entered. A short same-card double-tap guard prevents accidental duplicate entries.
- Select a medication row in **Timeline** to open its full details form. Saving updates that same event through an audit correction, preserving its original event time, mode and weight snapshot. Opening or canceling the form records nothing. Legacy dose/route drafts are restored in this form, and existing unrecorded full medication drafts remain accessible from the library until finished.
- Pending medication events remain visible in the record and PDF but do not contribute to administered dose totals. Explicitly completed arrest medications retain the existing timer behavior across known catalog/preset naming aliases. Calculator snapshots are detached when their order/preparation inputs change.
- The optional dose calculator and dedicated resuscitation preset tools remain available. The application and service-worker shell are version 37; upgrading does not clear the saved encounter.

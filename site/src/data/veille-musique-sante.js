// Veille : les effets thérapeutiques de la musique et du son en médecine.
const IMG = 'veilles/musique-sante/';

export default {
  slug: 'musique-sante',
  date: '2025-09-07',
  color: 'var(--orange)',
  context: { fr: 'Veille personnelle · Santé, neurosciences et son', en: 'Personal tech watch · Health, neuroscience and sound' },
  title: { fr: 'La musique qui soigne', en: 'Music that heals' },
  summary: {
    fr: 'Ce que la musique fait vraiment au corps, et où en est la recherche sur ses usages à l’hôpital : chirurgie, prématurés, Parkinson, AVC, démences, dépression, cancer… Ce qui est prouvé, ce qui est prometteur et ce qui reste à démontrer.',
    en: 'What music really does to the body, and where research stands on its use in hospitals: surgery, preterm babies, Parkinson’s, stroke, dementia, depression, cancer… What is proven, what is promising and what is still unproven.',
  },
  cover: { svg: 'heartbeat' },
  tags: ['Santé', 'Neurosciences', 'Musicothérapie', 'Son'],
  body: [
    { t: 'svg', name: 'heartbeat', alt: { fr: 'Un tracé de battements de cœur qui se transforme en onde musicale', en: 'A heartbeat trace turning into a musical wave' } },

    { t: 'h2', fr: 'Introduction', en: 'Introduction' },
    { t: 'p', fr: 'On écoute de la musique pour se détendre, se motiver ou se souvenir. Mais depuis une trentaine d’années, elle entre aussi à l’hôpital : casques au bloc opératoire, chansons en unité de soins pour les personnes atteintes d’Alzheimer, métronomes en rééducation, berceuses chantées aux prématurés… Les études scientifiques sur le sujet se comptent désormais par milliers. En 2019, un rapport de l’Organisation mondiale de la santé consacré aux arts et à la santé en a passé en revue plus de 3 000.', en: 'We listen to music to relax, get motivated or remember. But over the last thirty years it has also entered the hospital: headphones in the operating room, songs in Alzheimer’s care units, metronomes in rehabilitation, lullabies sung to preterm babies… Scientific studies on the topic now number in the thousands. In 2019, a World Health Organization report on the arts and health reviewed more than 3,000 of them.' },
    { t: 'quote', fr: 'Que fait réellement la musique sur le corps, en particulier celui des patients, et dans quels cas peut-elle vraiment les aider ?', en: 'What does music really do to the body, especially patients’ bodies, and in which cases can it truly help them?' },
    { t: 'p', fr: 'Pour y répondre, nous verrons d’abord les deux grandes façons d’utiliser la musique en soin, puis ce que la recherche sait de ses effets sur le cerveau et le corps. Nous ferons ensuite le point, situation par situation, sur ce qui est démontré, avant de regarder les pistes de recherche actuelles, les limites et la place de la musicothérapie en France.', en: 'To answer, we will first look at the two main ways music is used in care, then at what research knows about its effects on the brain and body. We will then review, case by case, what has been demonstrated, before looking at current research leads, the limits, and the place of music therapy in France.' },

    { t: 'h2', fr: 'Deux façons de soigner avec la musique', en: 'Two ways to care with music' },
    { t: 'p', fr: 'Les chercheurs distinguent deux familles d’interventions, et la différence compte beaucoup quand on lit les résultats.', en: 'Researchers distinguish two families of interventions, and the difference matters a lot when reading results.' },
    { t: 'svg', name: 'approaches', alt: { fr: 'Comparaison : musicothérapie et musique-médicament', en: 'Comparison: music therapy and music medicine' } },
    { t: 'ul', items: [
      { fr: '**La musicothérapie** : un professionnel formé construit une relation avec le patient autour de la musique, avec des objectifs de soin précis. Elle peut être **active** (jouer d’un instrument, chanter, improviser) ou **réceptive** (écouter et en parler).', en: '**Music therapy**: a trained professional builds a relationship with the patient through music, with precise care goals. It can be **active** (playing an instrument, singing, improvising) or **receptive** (listening and talking about it).' },
      { fr: '**La musique-médicament** (« music medicine ») : un soignant propose au patient d’écouter de la musique enregistrée, souvent avec un casque, par exemple avant une opération. C’est simple, peu coûteux et facile à généraliser.', en: '**Music medicine**: a caregiver offers the patient recorded music to listen to, often on headphones, for example before surgery. It is simple, cheap and easy to roll out.' },
    ] },
    { t: 'p', fr: 'Dans les grandes synthèses, la musicothérapie donne souvent des résultats plus réguliers sur des objectifs complexes (qualité de vie, humeur), tandis que la simple écoute suffit déjà pour réduire l’anxiété ou le stress ponctuels.', en: 'In large reviews, music therapy often gives more consistent results on complex goals (quality of life, mood), while simple listening is already enough to reduce short-term anxiety or stress.' },

    { t: 'h2', fr: 'Ce que la musique fait au corps', en: 'What music does to the body' },
    { t: 'svg', name: 'body', alt: { fr: 'Les quatre grands effets de la musique : cerveau, cœur, hormones et mouvement', en: 'The four main effects of music: brain, heart, hormones and movement' } },
    { t: 'h3', fr: 'Le cerveau : plaisir, émotions et mémoire', en: 'The brain: pleasure, emotions and memory' },
    { t: 'p', fr: 'En 2001, Anne Blood et Robert Zatorre (Université McGill) ont observé, en imagerie cérébrale, que les « frissons » musicaux activent les circuits de la **récompense**, les mêmes que ceux de la nourriture ou des relations sociales. En 2011, Valorie Salimpoor et son équipe ont montré pour la première fois que ces moments de plaisir intense s’accompagnent d’une libération de **dopamine** dans le striatum : on l’anticipe même quelques secondes avant le passage préféré.', en: 'In 2001, Anne Blood and Robert Zatorre (McGill University) used brain imaging to show that musical “chills” activate the **reward** circuits, the same ones as food or social bonds. In 2011, Valorie Salimpoor’s team showed for the first time that these peaks of pleasure come with a release of **dopamine** in the striatum: it even starts a few seconds before the favourite passage.' },
    { t: 'p', fr: 'La musique mobilise aussi les zones des émotions (amygdale), du langage, du mouvement et de la mémoire. La **mémoire musicale** est d’ailleurs souvent l’une des dernières à disparaître dans la maladie d’Alzheimer : des patients qui ne reconnaissent plus leurs proches peuvent encore chanter les paroles d’une chanson de leur jeunesse.', en: 'Music also engages areas for emotion (the amygdala), language, movement and memory. **Musical memory** is often one of the last to fade in Alzheimer’s disease: patients who no longer recognise their loved ones can still sing the lyrics of a song from their youth.' },
    { t: 'h3', fr: 'Le cœur et les hormones : moins de stress', en: 'Heart and hormones: less stress' },
    { t: 'p', fr: 'Une musique calme agit sur le **système nerveux autonome**, celui qui règle sans qu’on y pense la respiration, le rythme cardiaque et la tension. En 2020, une méta-analyse de 104 essais (plus de 9 600 participants) a confirmé que les interventions musicales réduisent le stress, avec un effet plus marqué sur le **rythme cardiaque** que sur la tension artérielle ou les hormones du stress comme le **cortisol**.', en: 'Calm music acts on the **autonomic nervous system**, which controls breathing, heart rate and blood pressure without us thinking about it. In 2020, a meta-analysis of 104 trials (over 9,600 participants) confirmed that music interventions reduce stress, with a stronger effect on **heart rate** than on blood pressure or stress hormones such as **cortisol**.' },
    { t: 'h3', fr: 'Le mouvement : le corps se cale sur le rythme', en: 'Movement: the body locks onto the beat' },
    { t: 'p', fr: 'Notre cerveau anticipe naturellement les pulsations d’un rythme et synchronise nos mouvements dessus : c’est l’**entraînement rythmique**. C’est pour cela qu’on tape du pied sans le vouloir. Ce mécanisme, qui passe par des circuits moteurs différents de ceux de la marche spontanée, est très utile en rééducation.', en: 'Our brain naturally anticipates the pulses of a rhythm and syncs our movements to them: this is **rhythmic entrainment**. It is why we tap our foot without meaning to. This mechanism, which uses motor circuits different from those of spontaneous walking, is very useful in rehabilitation.' },
    { t: 'h3', fr: 'Et la douleur ?', en: 'And pain?' },
    { t: 'p', fr: 'La musique ne supprime pas la douleur, mais elle change la façon dont on la perçoit : elle détourne l’attention, apaise l’anxiété qui l’amplifie et active des circuits du plaisir qui pourraient libérer des substances antidouleur naturelles. Résultat : les patients déclarent moins souffrir et ont parfois besoin de moins d’antalgiques.', en: 'Music does not remove pain, but it changes how we perceive it: it shifts attention, calms the anxiety that amplifies it and activates pleasure circuits that may release natural painkillers. As a result, patients report less pain and sometimes need fewer painkillers.' },

    { t: 'h2', fr: 'Dans quels cas ça aide : l’état des preuves', en: 'When it helps: the state of the evidence' },
    { t: 'p', fr: 'Pour juger, on s’appuie sur les **revues systématiques**, en particulier celles de la Collaboration Cochrane, qui rassemblent tous les essais cliniques sérieux sur une question et évaluent leur fiabilité. Voici une synthèse de ce qu’elles disent aujourd’hui.', en: 'To judge, we rely on **systematic reviews**, especially those from the Cochrane Collaboration, which gather every serious clinical trial on a question and rate how reliable they are. Here is a summary of what they say today.' },
    { t: 'svg', name: 'evidence', alt: { fr: 'Niveau de preuve des effets de la musique selon la situation médicale', en: 'Strength of evidence for music’s effects by medical situation' } },
    { t: 'h3', fr: 'Avant et après une opération', en: 'Before and after surgery' },
    { t: 'p', fr: 'C’est le domaine le mieux étudié. La revue Cochrane de 2013 (26 essais, 2 051 patients) conclut que l’écoute de musique avant une opération peut être une alternative aux médicaments contre l’anxiété. En 2015, une méta-analyse publiée dans **The Lancet** (73 essais, environ 7 000 patients) a montré que la musique réduit la douleur et l’anxiété après l’opération, ainsi que la consommation d’antidouleurs, et que l’effet existe même sous anesthésie générale.', en: 'This is the best-studied field. The 2013 Cochrane review (26 trials, 2,051 patients) concludes that listening to music before surgery may be an alternative to anti-anxiety drugs. In 2015, a meta-analysis in **The Lancet** (73 trials, about 7,000 patients) showed that music reduces pain and anxiety after surgery, as well as painkiller use, and that the effect exists even under general anaesthesia.' },
    { t: 'h3', fr: 'En réanimation', en: 'In intensive care' },
    { t: 'p', fr: 'Un essai publié dans **JAMA** en 2013 a suivi 373 patients sous respiration artificielle. Ceux qui pouvaient écouter la musique de leur choix étaient moins anxieux et ont eu besoin de **moins de sédatifs** que les autres.', en: 'A trial published in **JAMA** in 2013 followed 373 patients on mechanical ventilation. Those who could listen to music of their choice were less anxious and needed **fewer sedatives** than the others.' },
    { t: 'h3', fr: 'Les bébés prématurés', en: 'Preterm babies' },
    { t: 'p', fr: 'En néonatalogie, la voix des parents, les berceuses chantées ou la musique douce ont été testées dans de nombreux essais. La revue Cochrane de 2023 montre avec un bon niveau de confiance que le **rythme cardiaque** des bébés baisse après la séance, sans effet indésirable. En revanche, les effets sur l’oxygénation, le développement à long terme ou l’anxiété des parents restent incertains.', en: 'In neonatal units, parents’ voices, sung lullabies or soft music have been tested in many trials. The 2023 Cochrane review shows with good confidence that babies’ **heart rate** drops after the session, with no adverse effects. However, effects on oxygen levels, long-term development or parents’ anxiety remain uncertain.' },
    { t: 'h3', fr: 'Parkinson : réapprendre à marcher en rythme', en: 'Parkinson’s: relearning to walk to a beat' },
    { t: 'svg', name: 'rhythm', alt: { fr: 'Pas irréguliers sans repère, pas réguliers calés sur un métronome', en: 'Irregular steps without a cue, regular steps locked onto a metronome' } },
    { t: 'p', fr: 'La maladie de Parkinson perturbe le « métronome interne » du cerveau : les pas deviennent courts, irréguliers, et la marche peut se bloquer. La **stimulation auditive rythmique** (un métronome ou une musique au tempo adapté) donne un repère extérieur sur lequel caler ses pas. Une méta-analyse de 2018 (50 études, près de 1 900 participants) montre des gains sur la **vitesse de marche** et la **longueur des pas**, et d’autres synthèses trouvent moins d’épisodes de blocage.', en: 'Parkinson’s disease disrupts the brain’s “internal metronome”: steps become short and irregular, and walking can freeze. **Rhythmic auditory stimulation** (a metronome or music at a suitable tempo) gives an external cue to time one’s steps. A 2018 meta-analysis (50 studies, nearly 1,900 participants) shows gains in **walking speed** and **step length**, and other reviews find fewer freezing episodes.' },
    { t: 'h3', fr: 'Après un AVC', en: 'After a stroke' },
    { t: 'ul', items: [
      { fr: '**La parole** : chez certains patients aphasiques, la zone du langage est touchée mais celle du chant est préservée. La **thérapie mélodique et rythmée** (Melodic Intonation Therapy) s’en sert pour faire revenir des mots en les chantant. Les résultats sont encourageants mais reposent encore sur de petits essais.', en: '**Speech**: in some patients with aphasia, the language area is damaged but singing is preserved. **Melodic Intonation Therapy** uses this to bring words back by singing them. Results are promising but still rely on small trials.' },
      { fr: '**La mémoire et l’humeur** : en 2008, une étude finlandaise a montré que des patients qui écoutaient chaque jour leur musique préférée dans les mois suivant l’AVC récupéraient mieux leur mémoire verbale et étaient moins déprimés.', en: '**Memory and mood**: in 2008, a Finnish study showed that patients who listened to their favourite music every day in the months after a stroke recovered verbal memory better and were less depressed.' },
      { fr: '**Le bras et la main** : jouer d’un instrument (piano, percussions) en rééducation pourrait améliorer la motricité fine, mais les preuves restent de faible qualité.', en: '**Arm and hand**: playing an instrument (piano, drums) in rehabilitation may improve fine motor skills, but the evidence is still low quality.' },
    ] },
    { t: 'h3', fr: 'Démences et maladie d’Alzheimer', en: 'Dementia and Alzheimer’s disease' },
    { t: 'p', fr: 'Selon la revue Cochrane, la musicothérapie **améliore probablement les symptômes dépressifs** et peut améliorer les troubles du comportement en général chez les personnes atteintes de démence. En revanche, elle ne réduit pas l’agitation ni l’agressivité. Les soignants rapportent surtout des moments de reconnexion : souvenirs qui reviennent, sourires, échanges retrouvés.', en: 'According to the Cochrane review, music therapy **probably improves depressive symptoms** and may improve behavioural problems in general in people with dementia. It does not, however, reduce agitation or aggression. Caregivers mostly report moments of reconnection: memories coming back, smiles, renewed exchanges.' },
    { t: 'h3', fr: 'Dépression', en: 'Depression' },
    { t: 'p', fr: 'La revue Cochrane de 2017 (9 études, 421 personnes) conclut que la musicothérapie **ajoutée au traitement habituel** apporte un bénéfice à court terme sur les symptômes dépressifs. Elle ne remplace ni les médicaments ni la psychothérapie, mais les complète.', en: 'The 2017 Cochrane review (9 studies, 421 people) concludes that music therapy **added to usual treatment** brings a short-term benefit on depressive symptoms. It does not replace medication or psychotherapy, but complements them.' },
    { t: 'h3', fr: 'Cancer', en: 'Cancer' },
    { t: 'p', fr: 'La revue Cochrane de 2021 trouve que la musique pourrait fortement réduire l’anxiété et modérément la douleur des patients atteints de cancer, sans effet indésirable. Mais la plupart des essais présentent un risque de biais élevé : les chercheurs appellent à la prudence. La musicothérapie (avec un professionnel) semble plus efficace que la simple écoute pour la qualité de vie et la fatigue.', en: 'The 2021 Cochrane review finds that music may greatly reduce anxiety and moderately reduce pain in people with cancer, with no adverse effects. But most trials carry a high risk of bias: researchers urge caution. Music therapy (with a professional) seems more effective than listening alone for quality of life and fatigue.' },

    { t: 'h2', fr: 'Les pistes de recherche actuelles', en: 'Current research leads' },
    { t: 'h3', fr: 'Le son à 40 Hz contre Alzheimer ?', en: '40 Hz sound against Alzheimer’s?' },
    { t: 'svg', name: 'gamma', alt: { fr: 'Une onde à 40 Hz : quarante oscillations par seconde', en: 'A 40 Hz wave: forty oscillations per second' } },
    { t: 'p', fr: 'C’est l’une des pistes les plus suivies. L’équipe de Li-Huei Tsai, au MIT, stimule le cerveau avec un son et une lumière qui clignotent **40 fois par seconde**, la fréquence des ondes « gamma » qui s’affaiblissent dans la maladie d’Alzheimer. Chez la souris, cette stimulation réduit les plaques amyloïdes ; une étude parue dans **Nature** en 2024 montre qu’elle stimule le « système glymphatique », qui nettoie le cerveau de ses déchets. Chez l’humain, de petits essais pilotes ont montré que c’est sans danger, avec des signes sur le sommeil et l’autonomie. Un grand essai clinique est en cours pour savoir si l’effet est réel chez les patients.', en: 'This is one of the most watched leads. Li-Huei Tsai’s team at MIT stimulates the brain with sound and light flickering **40 times per second**, the frequency of “gamma” waves that weaken in Alzheimer’s disease. In mice, this stimulation reduces amyloid plaques; a study published in **Nature** in 2024 shows it boosts the “glymphatic system”, which clears waste from the brain. In humans, small pilot trials have shown it is safe, with signs of benefit on sleep and daily living. A large clinical trial is under way to find out whether the effect is real in patients.' },
    { t: 'h3', fr: 'Musique personnalisée et applications', en: 'Personalised music and apps' },
    { t: 'p', fr: 'Les essais montrent souvent que la musique **choisie par le patient** marche mieux qu’une playlist imposée. D’où l’essor d’outils numériques qui adaptent la musique en temps réel au patient : tempo calé sur la marche grâce aux capteurs d’un téléphone, playlists ajustées au rythme cardiaque, ou musique générée par IA pour accompagner une séance de relaxation. Certains sont développés comme de véritables dispositifs médicaux, avec des essais cliniques à l’appui.', en: 'Trials often show that **patient-chosen** music works better than an imposed playlist. Hence the rise of digital tools that adapt music to the patient in real time: tempo matched to walking with phone sensors, playlists tuned to heart rate, or AI-generated music for a relaxation session. Some are developed as genuine medical devices, backed by clinical trials.' },
    { t: 'h3', fr: 'Ce qui reste à prouver', en: 'What is still unproven' },
    { t: 'p', fr: 'Beaucoup de promesses circulent sur internet : « battements binauraux » censés modifier les ondes cérébrales, fréquences « miracles » à 432 ou 528 Hz… Les études sérieuses sur ces sujets sont rares, petites, et ne montrent pas d’effet spécifique au-delà de la détente qu’apporte n’importe quelle musique agréable.', en: 'Many claims circulate online: “binaural beats” said to change brain waves, “miracle” frequencies at 432 or 528 Hz… Serious studies on these topics are rare and small, and show no specific effect beyond the relaxation any pleasant music brings.' },

    { t: 'h2', fr: 'Les limites', en: 'The limits' },
    { t: 'ul', items: [
      { fr: '**Des essais souvent petits** : beaucoup d’études portent sur quelques dizaines de patients, ce qui rend les résultats fragiles.', en: '**Often small trials**: many studies include only a few dozen patients, which makes results fragile.' },
      { fr: '**Impossible de faire un placebo** : un patient sait toujours s’il écoute de la musique ou non, ce qui complique l’évaluation.', en: '**No placebo possible**: a patient always knows whether they are listening to music, which makes evaluation harder.' },
      { fr: '**Des pratiques très variées** : type de musique, durée, fréquence, présence ou non d’un thérapeute… il est difficile de comparer les études entre elles.', en: '**Very varied practices**: type of music, length, frequency, with or without a therapist… studies are hard to compare.' },
      { fr: '**Un complément, pas un remplacement** : la musique accompagne les traitements, elle ne guérit ni le cancer ni Parkinson.', en: '**A complement, not a replacement**: music supports treatment; it cures neither cancer nor Parkinson’s.' },
      { fr: '**Pas sans précaution** : un volume trop fort abîme l’audition, et une musique mal choisie peut raviver des souvenirs douloureux. D’où l’intérêt d’un professionnel formé.', en: '**Not without care**: loud volume damages hearing, and badly chosen music can stir painful memories. Hence the value of a trained professional.' },
    ] },

    { t: 'h2', fr: 'Et en France ?', en: 'And in France?' },
    { t: 'p', fr: 'La musicothérapie est présente dans de nombreux hôpitaux, EHPAD, services de soins palliatifs et centres de rééducation. Pourtant, **ce n’est pas une profession de santé réglementée** : il n’existe pas de diplôme d’État et le titre de musicothérapeute n’est pas protégé. Les formations reconnues par la profession sont des diplômes universitaires, comme ceux de l’Université Paul-Valéry de Montpellier (depuis la fin des années 1970) ou de Nantes Université, et la Fédération française de musicothérapie a établi un référentiel de compétences. La question d’une reconnaissance officielle est régulièrement posée au Parlement.', en: 'Music therapy is present in many hospitals, nursing homes, palliative care units and rehabilitation centres. Yet **it is not a regulated health profession**: there is no state diploma and the title of music therapist is not protected. Training recognised by the profession consists of university diplomas, such as those of Paul-Valéry University in Montpellier (since the late 1970s) or Nantes University, and the French Music Therapy Federation has set out a skills framework. The question of official recognition is regularly raised in Parliament.' },

    { t: 'h2', fr: 'Conclusion', en: 'Conclusion' },
    { t: 'p', fr: 'La musique n’est pas une potion magique, mais ce n’est plus seulement un loisir à l’hôpital. Ses effets sur le stress, l’anxiété et la douleur autour d’une opération sont solidement établis ; ceux sur la marche dans Parkinson, l’humeur dans les démences ou la dépression sont encourageants ; d’autres, comme la stimulation à 40 Hz, attendent encore la preuve chez l’humain. Simple, peu coûteuse et sans effet indésirable notable, elle a toute sa place à côté des traitements.', en: 'Music is not a magic potion, but in hospitals it is no longer just a pastime. Its effects on stress, anxiety and pain around surgery are well established; those on walking in Parkinson’s, mood in dementia or depression are promising; others, such as 40 Hz stimulation, still await proof in humans. Simple, cheap and with no notable side effects, it fully deserves a place alongside treatment.' },
    { t: 'quote', fr: 'Demain, avec les capteurs et l’IA, saura-t-on prescrire une musique comme on prescrit un médicament : la bonne, au bon moment, pour le bon patient ?', en: 'Tomorrow, with sensors and AI, will we be able to prescribe music the way we prescribe a drug: the right one, at the right time, for the right patient?' },

    { t: 'sources', groups: [
      { title: { fr: 'Synthèses générales', en: 'General reviews' }, links: [
        'https://iris.who.int/handle/10665/329834',
        'https://pubmed.ncbi.nlm.nih.gov/31167611/',
      ] },
      { title: { fr: 'Cerveau et plaisir', en: 'Brain and pleasure' }, links: [
        'https://www.pnas.org/doi/10.1073/pnas.191355898',
        'https://www.doi.org/10.1038/NN.2726',
      ] },
      { title: { fr: 'Chirurgie et réanimation', en: 'Surgery and intensive care' }, links: [
        'https://www.cochrane.org/CD006908/ANAESTH_music-reduce-anxiety-surgery',
        'https://pubmed.ncbi.nlm.nih.gov/26277246/',
        'https://pubmed.ncbi.nlm.nih.gov/29665028/',
        'https://jamanetwork.com/journals/jama/fullarticle/1685726',
      ] },
      { title: { fr: 'Prématurés', en: 'Preterm babies' }, links: [
        'https://www.cochrane.org/evidence/CD013472_can-music-and-vocal-interventions-benefit-preterm-infants-and-their-parents',
      ] },
      { title: { fr: 'Parkinson et AVC', en: 'Parkinson’s and stroke' }, links: [
        'https://link.springer.com/10.1038/s41598-017-16232-5',
        'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9366143/',
        'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8371046/',
        'https://www.cochrane.org/CD006787/STROKE_music-interventions-acquired-brain-injury',
        'https://academic.oup.com/brain/article/131/3/866/333075',
      ] },
      { title: { fr: 'Démences, dépression, cancer', en: 'Dementia, depression, cancer' }, links: [
        'https://www.cochrane.org/CD003477/DEMENTIA_music-based-interventions-people-dementia',
        'https://www.cochrane.org/CD004517/DEPRESSN_music-therapy-depression',
        'https://pubmed.ncbi.nlm.nih.gov/34637527/',
      ] },
      { title: { fr: 'Stimulation à 40 Hz', en: '40 Hz stimulation' }, links: [
        'https://www.nccih.nih.gov/research/research-results/multisensory-gamma-stimulation-promotes-glymphatic-clearance-of-amyloid-in-alzheimers-disease-models',
        'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9714926/',
        'https://pubmed.ncbi.nlm.nih.gov/34630050/',
      ] },
      { title: { fr: 'La musicothérapie en France', en: 'Music therapy in France' }, links: [
        'https://questions.assemblee-nationale.fr/q17/17-10922QE.htm',
        'https://hal-mines-paristech.archives-ouvertes.fr/hal-03429490',
      ] },
    ] },
  ],
};

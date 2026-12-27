// Starting data for a new database: the catalogue, sample providers and reviews.

export const CATEGORIES = [
  ['appliances', 'AC & appliances'],
  ['electrical', 'Electrical'],
  ['plumbing', 'Plumbing'],
  ['carpentry', 'Carpentry & fittings'],
  ['cleaning', 'Cleaning & pest control'],
  ['painting', 'Painting'],
  ['salon', 'Salon & spa'],
  ['grooming', 'Grooming for men'],
];

// slug, category, name, description, minutes, typical price
export const SERVICES = [
  ['ac-foam-service', 'appliances', 'AC foam-jet service', 'Indoor unit washed with foam, filters and drain cleared.', 60, 899],
  ['ac-gas-refill', 'appliances', 'AC gas refill', 'Leak check, then a refill to the right pressure.', 90, 2499],
  ['refrigerator-repair', 'appliances', 'Refrigerator repair', 'Diagnosis of cooling, noise or water problems.', 60, 349],
  ['washing-machine-repair', 'appliances', 'Washing machine repair', 'Diagnosis of spin, drain or power problems.', 60, 349],
  ['microwave-repair', 'appliances', 'Microwave repair', 'Diagnosis of heating, turntable or panel faults.', 60, 299],
  ['water-purifier-repair', 'appliances', 'Water purifier repair', 'Filter check, flow test and leak repair.', 60, 299],
  ['chimney-repair', 'appliances', 'Chimney repair', 'Suction, motor and light faults looked at and fixed.', 90, 449],
  ['geyser-repair', 'appliances', 'Geyser repair', 'Heating element, thermostat and leak checks.', 60, 349],
  ['tv-repair', 'appliances', 'Television repair', 'Picture, sound and power faults diagnosed at home.', 60, 399],
  ['switchbox-installation', 'electrical', 'Switchbox installation', 'A new switchbox fitted, wired and tested.', 30, 249],
  ['fan-repair', 'electrical', 'Fan repair', 'Slow, noisy or dead ceiling and table fans.', 30, 199],
  ['stabiliser-installation', 'electrical', 'Stabiliser installation', 'Voltage stabiliser mounted and connected.', 30, 219],
  ['flush-tank-repair', 'plumbing', 'Flush tank repair', 'Leaking, running or broken flush tanks.', 30, 249],
  ['tap-repair', 'plumbing', 'Tap repair', 'Drips and stiff handles fixed, washer included.', 30, 149],
  ['tap-installation', 'plumbing', 'Tap installation', 'Your new kitchen or bathroom tap fitted.', 30, 199],
  ['cupboard-hinge', 'carpentry', 'Cupboard hinge fitting', 'Sagging or broken hinges replaced and aligned.', 30, 179],
  ['curtain-rod', 'carpentry', 'Curtain rod installation', 'Rod and brackets levelled and fixed.', 30, 199],
  ['drill-and-hang', 'carpentry', 'Drill and hang', 'Frames, mirrors and shelves put up on any wall.', 30, 149],
  ['home-deep-cleaning', 'cleaning', 'Home deep cleaning', 'Rooms, kitchen and bathrooms cleaned top to bottom.', 180, 2999],
  ['pest-control', 'cleaning', 'Pest control', 'Kitchen and bathroom treated for cockroaches and ants.', 60, 999],
  ['wall-painting', 'painting', 'Wall painting', 'One room prepped and painted, two coats.', 240, 3999],
  ['facial-cleanup', 'salon', 'Facial and clean-up', 'Cleanse, exfoliation, massage and mask.', 60, 799],
  ['waxing', 'salon', 'Waxing', 'Full arms and legs, with single-use supplies.', 60, 649],
  ['threading', 'salon', 'Threading', 'Eyebrows, upper lip and forehead.', 30, 149],
  ['manicure', 'salon', 'Manicure', 'Shaping, cuticle care, scrub and polish.', 60, 499],
  ['pedicure', 'salon', 'Pedicure', 'Soak, scrub, heel care and polish.', 60, 599],
  ['hair-care', 'salon', 'Hair spa', 'Wash, conditioning mask and blow-dry.', 90, 899],
  ['swedish-massage', 'salon', 'Swedish massage', 'Full-body massage with light to medium pressure.', 60, 1499],
  ['mens-haircut', 'grooming', 'Haircut and beard styling', 'Cut, beard shape-up and clean finish.', 60, 349],
  ['mens-facial', 'grooming', 'Facial and clean-up for men', 'Cleanse, scrub and mask for sun and dust.', 60, 599],
  ['mens-hair-colour', 'grooming', 'Hair colour for men', 'Ammonia-free colour, patch test first.', 60, 449],
];

export const AREAS = {
  Bengaluru: ['Indiranagar', 'Jayanagar', 'HSR Layout', 'Whitefield', 'Malleshwaram'],
  Delhi: ['Saket', 'Dwarka', 'Lajpat Nagar', 'Rohini', 'Karol Bagh'],
  Mumbai: ['Andheri', 'Bandra', 'Powai', 'Dadar', 'Borivali'],
  Pune: ['Kothrud', 'Baner', 'Viman Nagar', 'Aundh', 'Hadapsar'],
};

// Every city gets one provider of each kind.
export const TEAMS = [
  [['electrical', 'plumbing', 'carpentry'], 'Small jobs around the house, done in one visit. I bring my own tools and tidy up after.'],
  [['appliances'], 'I repair home appliances and tell you the cost before I open anything up.'],
  [['appliances', 'electrical'], 'Appliance and wiring work. I test everything in front of you before I leave.'],
  [['plumbing', 'carpentry'], 'Taps, tanks, hinges and shelves. If a part is needed, I share the bill for it.'],
  [['cleaning', 'painting'], 'A two-person crew. We cover the furniture, do the work and clear the mess.'],
  [['cleaning', 'painting'], 'Careful cleaning and neat edges. Tell us about pets or allergies in the notes.'],
  [['salon'], 'Salon care at home with sealed, single-use supplies.'],
  [['salon'], 'Unhurried appointments at home. I bring towels, sheets and a folding bed.'],
  [['grooming'], 'Haircuts and beards at home, with sanitised kits and no mess left behind.'],
  [['grooming'], 'Classic cuts, colour and skin care for men. Seniors are welcome.'],
  [['appliances', 'electrical', 'plumbing'], 'One visit for the fridge, the fan and the tap. Send a photo in the notes if you can.'],
  [['electrical', 'plumbing', 'carpentry'], 'Repairs for flats and small offices. Evenings are usually open.'],
  [['cleaning', 'painting'], 'We move the furniture, do the job and put everything back.'],
  [['salon', 'grooming'], 'Hair and skin care for the whole family, in one appointment or several.'],
];

export const PROVIDER_NAMES = [
  'Ravi Kulkarni', 'Imran Shaikh', 'Joseph Dsouza', 'Manoj Pillai', 'Bright Rooms', 'Neat & Sons', 'Lakshmi Nair', 'Farah Khan', 'Suresh Babu', 'Arjun Shetty', 'Naveen Gowda', 'Peter Mathew', 'Spotless Two', 'Rekha Murthy',
  'Harpreet Gill', 'Deepak Yadav', 'Vikram Chauhan', 'Naresh Saini', 'Saaf Ghar', 'Two Coats', 'Pooja Bhatia', 'Meher Arora', 'Aslam Qureshi', 'Rohit Tomar', 'Gurmeet Sethi', 'Anil Rawat', 'Dust & Colour', 'Shalini Kapoor',
  'Ganesh Sawant', 'Faisal Ansari', 'Kiran Parab', 'Sunil Gaikwad', 'Fresh Corner', 'Home Again', 'Snehal Rane', 'Tina Fernandes', 'Mahesh Jadhav', 'Danish Sayyed', 'Rohan Pednekar', 'Salim Memon', 'Shine Crew', 'Bhavna Shah',
  'Prakash Joshi', 'Amol Deshmukh', 'Nitin Bhosale', 'Santosh More', 'Clear Space', 'Good Walls', 'Rutuja Patil', 'Anita Kamble', 'Yusuf Tamboli', 'Omkar Shinde', 'Vishal Pawar', 'Akash Kale', 'Tidy Trio', 'Neha Gokhale',
];

export const CUSTOMER_NAMES = ['Ananya Rao', 'Kabir Mehta', 'Divya Iyer', 'Rahul Bose', 'Sara Thomas', 'Nikhil Jain', 'Zoya Ali', 'Tanvi Desai', 'Arnav Gupta', 'Leela Menon'];

export const COMMENTS = {
  5: ['Came on time and finished quickly.', 'Explained the problem before starting. No surprises on price.', 'Very neat work. Would book again.', 'Polite, careful and left the place clean.'],
  4: ['Good work, arrived about ten minutes late.', 'Did the job well. Had to go out once for a part.', 'Happy with the result.'],
  3: ['Work was fine but took longer than planned.', 'Okay overall. Needed a second look at one spot.'],
};

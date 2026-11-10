// A small demo family across five generations. Peter and Emily are first cousins,
// so their children (Noah, Mia) show "pedigree collapse": Walter & Rose appear twice.
export function sampleData() {
  const P = (id, firstName, lastName, gender, birthDate, extra = {}) => ({
    id, firstName, lastName, gender, birthDate, parentIds: [], ...extra,
  });
  const people = [
    P('walter', 'Walter', 'Hart', 'male', '1921-03-02', { deathDate: '1994', birthPlace: 'Bristol', occupation: 'Carpenter', hobbies: ['Woodworking', 'Chess'], bio: 'Built most of the furniture that is still in the family house.' }),
    P('rose', 'Rose', 'Hart', 'female', '1924', { deathDate: '2011', birthPlace: 'Bath', occupation: 'Schoolteacher', hobbies: ['Gardening', 'Piano'], bio: 'Kept the family recipe book, now passed down to Mia.' }),
    P('george', 'George', 'Brooks', 'male', '1922', { deathDate: '1990', birthPlace: 'Plymouth', occupation: 'Fisherman', hobbies: ['Sailing'] }),
    P('clara', 'Clara', 'Brooks', 'female', '1926', { deathDate: '2003', hobbies: ['Knitting', 'Crosswords'] }),
    P('thomas', 'Thomas', 'Hart', 'male', '1948-04-12', { parentIds: ['walter', 'rose'], birthPlace: 'Bristol', occupation: 'Engineer', hobbies: ['Cycling', 'Photography'] }),
    P('helen', 'Helen', 'Hart', 'female', '1950-09-30', { parentIds: ['george', 'clara'], occupation: 'Nurse', hobbies: ['Reading', 'Baking'] }),
    P('margaret', 'Margaret', 'Lane', 'female', '1951-02-03', { parentIds: ['walter', 'rose'], occupation: 'Librarian', hobbies: ['Birdwatching'] }),
    P('david', 'David', 'Lane', 'male', '1949', { deathDate: '2019', occupation: 'Architect', hobbies: ['Sketching', 'Hiking'] }),
    P('james', 'James', 'Hart', 'male', '1955-11-21', { parentIds: ['walter', 'rose'], occupation: 'Musician', hobbies: ['Guitar', 'Travel'] }),
    P('anna', 'Anna', 'Ortiz', 'female', '1975-06-01', { parentIds: ['thomas', 'helen'], occupation: 'Doctor', hobbies: ['Running'] }),
    P('sam', 'Sam', 'Ortiz', 'male', '1973', { occupation: 'Chef', hobbies: ['Cooking', 'Football'] }),
    P('peter', 'Peter', 'Hart', 'male', '1978-03-15', { parentIds: ['thomas', 'helen'], occupation: 'Software developer', hobbies: ['Board games', 'Climbing'] }),
    P('emily', 'Emily', 'Hart', 'female', '1980-08-22', { parentIds: ['margaret', 'david'], occupation: 'Veterinarian', hobbies: ['Horse riding', 'Painting'], bio: 'Peter and Emily are first cousins — they met again at a family reunion in 2002.' }),
    P('lucas', 'Lucas', 'Lane', 'male', '1974-12-09', { parentIds: ['margaret', 'david'], occupation: 'Pilot', hobbies: ['Flying', 'Tennis'] }),
    P('priya', 'Priya', 'Shah', 'female', '1976', { occupation: 'Lawyer', hobbies: ['Yoga'] }),
    P('zoe', 'Zoe', 'Lane', 'female', '2001-05-17', { parentIds: ['lucas', 'priya'], occupation: 'Student', hobbies: ['Dance'] }),
    P('leo', 'Leo', 'Ortiz', 'male', '2003-10-02', { parentIds: ['anna', 'sam'], hobbies: ['Skateboarding', 'Drums'] }),
    P('noah', 'Noah', 'Hart', 'male', '2006-01-25', { parentIds: ['peter', 'emily'], hobbies: ['Football', 'Video games', 'Astronomy'] }),
    P('mia', 'Mia', 'Hart', 'female', '2009-07-11', { parentIds: ['peter', 'emily'], hobbies: ['Swimming', 'Drawing'] }),
  ];
  const U = (id, a, b, status = 'married') => ({ id, a, b, status });
  const unions = [
    U('u1', 'walter', 'rose'),
    U('u2', 'george', 'clara'),
    U('u3', 'thomas', 'helen'),
    U('u4', 'margaret', 'david'),
    U('u5', 'anna', 'sam'),
    U('u6', 'peter', 'emily'),
    U('u7', 'lucas', 'priya', 'divorced'),
  ];
  return { people, unions };
}

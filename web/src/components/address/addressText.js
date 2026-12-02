// One-line text for an address (saved address, checkout summary, order page):
//   "Ghazali Hostel, Block B, Room 214"   or   "House 12, Street 4, G-11/2, Islamabad"
// "12" -> "House 12", but "House 12" stays as typed (people write it both ways).
const labelled = (label, value) =>
  value && (value.toLowerCase().startsWith(label.toLowerCase()) ? value : `${label} ${value}`);

export function addressLine(a) {
  if (!a) return '';
  const parts =
    a.address_type === 'HOSTEL' || a.delivery_type === 'HOSTEL'
      ? [
          a.hostel_name ? `${a.hostel_name} Hostel` : 'Hostel',
          labelled('Block', a.block_or_wing),
          labelled('Room', a.room_no),
        ]
      : [labelled('House', a.house_no), a.street_area, a.city];
  return parts.filter(Boolean).join(', ');
}

// The form's values for an address (text inputs need '' instead of null).
export function addressToForm(a) {
  return {
    address_type: a?.address_type ?? a?.delivery_type ?? 'HOSTEL',
    hostel_id: a?.hostel_id ? String(a.hostel_id) : '',
    block_or_wing: a?.block_or_wing ?? '',
    room_no: a?.room_no ?? '',
    house_no: a?.house_no ?? '',
    street_area: a?.street_area ?? '',
    city: a?.city ?? 'Islamabad',
    landmark: a?.landmark ?? '',
  };
}

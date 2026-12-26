"""Makes public/tosder-template.xlsx and the file for the import test. Needs openpyxl. Run from the project folder."""
import datetime as dt
import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

TRIPS = [("Trip", 30), ("First day", 14), ("Last day", 14), ("Main currency", 15), ("Budget", 12), ("Food budget", 14), ("1 USD in EUR", 14), ("Notes", 50)]
ACTIVITIES = [("Trip", 28), ("Country", 16), ("City", 18), ("Date", 14), ("Start", 9), ("End", 9), ("Activity", 34), ("Place", 28), ("Category", 18), ("Transport", 18), ("From", 20), ("To", 20),
              ("Estimated cost", 15), ("Currency", 11), ("Booked", 10), ("Paid", 11), ("Paid currency", 14), ("Date paid", 14), ("Notes", 50)]
CHOICES = {"Category": "Attraction,Restaurant,Accommodation,Transportation,Shopping,Entertainment,Outdoor activity,Other",
           "Transport": "Flight,Train,Bus,Metro or tram,Cable car or lift,Car or taxi,Boat,Motorbike,On foot,Other", "Booked": "Yes,No"}
HELP = ["Plan your trips in Excel", "",
        "1. In the Trips tab, write one row for each trip.", "2. In the Activities tab, write one row for each activity. Use the same trip name as in the Trips tab.",
        "3. Replace the example rows in both tabs with your own.", "4. In Tosder, open My Trips and choose Import from Excel. You will see everything before it is saved.", "",
        "Only Trip and Activity are needed. Leave a cell empty if you don't know it.", "Write dates like 2026-05-31 and times like 18:30. An end time earlier than the start is the next day.",
        "Write currencies as codes, like USD, EUR or KHR.",
        "The column \"1 USD in EUR\" is an exchange rate. Change the two codes in its title to the ones you need, and add a column for each other rate.",
        "Fill in Paid only for what you have really paid."]
bold = Font(name="Arial", size=10, bold=True, color="FFFFFF")
plain = Font(name="Arial", size=10)


def table(sheet, columns, rows):
    for number, (title, width) in enumerate(columns, 1):
        cell = sheet.cell(1, number, title)
        cell.font, cell.fill, cell.alignment = bold, PatternFill("solid", fgColor="0077FF"), Alignment(vertical="center")
        letter = get_column_letter(number)
        sheet.column_dimensions[letter].width = width
        if title in CHOICES:
            choice = DataValidation(type="list", formula1=f'"{CHOICES[title]}"', allow_blank=True, showErrorMessage=True)
            sheet.add_data_validation(choice)
            choice.add(f"{letter}2:{letter}500")
        for row in range(2, 501):
            kind = "yyyy-mm-dd" if title in ("First day", "Last day", "Date", "Date paid") else "hh:mm" if title in ("Start", "End") else None
            if kind or row < len(rows) + 2:
                cell = sheet.cell(row, number)
                cell.font = plain
                if kind:
                    cell.number_format = kind
    for number, values in enumerate(rows, 2):
        for title, value in values.items():
            sheet.cell(number, [name for name, _ in columns].index(title) + 1, value)
    sheet.freeze_panes = "B2"
    sheet.row_dimensions[1].height = 24


def workbook(path, trips, activities):
    book = openpyxl.Workbook()
    guide = book.active
    guide.title = "How to use"
    guide.column_dimensions["A"].width = 110
    guide.sheet_view.showGridLines = False
    for number, line in enumerate(HELP, 1):
        guide.cell(number, 1, line).font = Font(name="Arial", size=16, bold=True) if number == 1 else plain
        guide.cell(number, 1).alignment = Alignment(wrap_text=True, vertical="top")
    guide.row_dimensions[11].height = 28
    table(book.create_sheet("Trips"), TRIPS, trips)
    table(book.create_sheet("Activities"), ACTIVITIES, activities)
    book.save(path)


day, at = dt.date, dt.time
angkor = "Example: Siem Reap weekend"
workbook("public/tosder-template.xlsx",
         [{"Trip": angkor, "First day": day(2027, 1, 16), "Last day": day(2027, 1, 17), "Main currency": "USD", "Budget": 150, "Food budget": 40}],
         [{"Trip": angkor, "Country": "Cambodia", "City": "Siem Reap", "Date": day(2027, 1, 16), "Start": at(7), "End": at(13), "Activity": "Phnom Penh to Siem Reap", "Category": "Transportation", "Transport": "Bus",
           "From": "Phnom Penh", "To": "Siem Reap", "Estimated cost": 15, "Currency": "USD", "Booked": "Yes", "Paid": 15, "Paid currency": "USD", "Date paid": day(2027, 1, 4), "Notes": "Seats 5 and 6"},
          {"Trip": angkor, "Country": "Cambodia", "City": "Siem Reap", "Date": day(2027, 1, 17), "Start": at(5), "Activity": "Sunrise at Angkor Wat", "Place": "West entrance", "Category": "Attraction", "Transport": "Car or taxi", "Estimated cost": 37, "Currency": "USD", "Booked": "No"}])

alps = "Alps by train"
workbook("tests/browser/files/trips.xlsx",
         [{"Trip": alps, "First day": day(2030, 5, 6), "Last day": day(2030, 5, 8), "Main currency": "EUR", "Budget": 300, "Food budget": 60, "1 USD in EUR": 0.8, "Notes": "Two countries"}, {"Trip": "Day out"}],
         [{"Trip": alps, "Country": "Austria", "City": "Innsbruck", "Date": day(2030, 5, 7), "Start": at(9), "Activity": "Cable car", "Category": "Outdoor activity", "Transport": "Cable car or lift", "Estimated cost": 20, "Currency": "EUR"},
          {"Trip": alps, "Country": "Germany", "City": "Munich", "Date": day(2030, 5, 6), "Start": at(22), "End": at(6), "Activity": "Night train", "Category": "Transportation", "Transport": "Train", "From": "Berlin", "To": "Munich",
           "Estimated cost": 40, "Currency": "EUR", "Booked": "Yes", "Paid": 50, "Paid currency": "USD"},
          {"Trip": "Day out", "Country": "Cambodia", "City": "Kep", "Start": at(12), "Activity": "Crab lunch", "Category": "Restaurant"},
          {"Trip": "Broken trip", "Date": "next week", "Activity": "Something"}])

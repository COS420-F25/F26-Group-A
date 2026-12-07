# F26-Group-A
COS 420 Group Project

## Team Ant
Motto: We ball regardless

**Roles**

Project Manager: Cyril Agbewali

Developers: Andrew Bobay, Kelvin Nana Gyebi, Zachary Bailey, Ryan Bowley

Designers: Alexander Higgins, Ryan Hallett

---
### Mission Statement:
Our mission is to build a high-trust, collaborative environment where every team member is empowered to learn, contribute, and communicate openly.

---

### Problem Statement:
Students often struggle to learn how to improve their learning and performance while also lacking a supportive community to help them reflect on their experiences. Reflection groups can provide this support, but organizing productive groups can be difficult and time-consuming for facilitators and students alike. 

It is also hard to get enough motivation to try a new practice like reflection groups, for students and even instructors. People have ideas about why reflection groups would not work, based on prior knowledge/experiences or misconceptions about what reflection groups are. 

For example, students may be reluctant to seek out reflection groups on their own. At the same time, instructors and other facilitators may struggle to find and match students into groups that work well together. 

Reflection groups can be more productive when members share similar experiences, challenges, and perspectives because these similarities can make it easier to empathize, exchange relevant advice, be more vulnerable, and feel comfortable sharing struggles. However, finding these compatible group members can require significant effort from facilitators. 

How might we design supportive tools to enable students and instructors to get over the motivation barrier to trying reflection groups, then find and sustain compatible reflection groups, so students can have more beneficial reflection experiences, while requiring less facilitation effort (even when an instructor does not organize groups)?

| Problem | Why / Cause | Foothold for solution/way to address the cause |
| :---- | :---- | :---- |
| It is also hard to get enough motivation to try a new practice like reflection groups, for students and even instructors.  | People have ideas about why reflection groups would not work, based on prior knowledge/experiences or misconceptions about what reflection groups are. | Show convincing arguments on how and why reflection groups work, including prior evidence Explain reflection groups clearly and succinctly to address misconceptions |
| Forming compatible groups requires time and effort, which instructors are not ready to commit to. | Matching on experiences, challenges, and schedule is time-consuming when done by hand. | Automating the matching using the survey data. |
| Reflection groups are difficult to sustain without a structure (agenda)  | There is no support/accountability after the groups are formed | Provide a weekly agenda and drop-in to keep the groups meeting and creating some form of accountability |

## How-to
- To clone the repo: `git clone https://github.com/COS420-F25/F26-Group-A.git`
- Install Dependencies: `npm install` 
- Run Program on `localhost:4321`: `npm run dev`

All Astro Commands - All commands are run from the root of the project in a terminal:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run build`           | Build your production site to `./dist/`          |
| `npm run preview`         | Preview your build locally, before deploying     |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Get help using the Astro CLI                     |
| `npm run host`            | Starts the dev server on local ips               |

### Build & Deploy
Run this to login into firebase
`npm.cmd exec -- firebase login`

To start the web app run the command below, this will build and deploy the app. This command will also redeploy the app if you disable hosting (See following command)
`npm.cmd run build && npm.cmd exec -- firebase deploy --only hosting --project studybuddys-cos420f26`

To stop hosting run the following command
`npm.cmd exec -- firebase hosting:disable --project studybuddys-cos420f26`

Link to view the app: https://studybuddys-cos420f26.web.app/#home


### User Screenshots 
Ryan B. <img width="1904" height="1036" alt="image" src="https://github.com/user-attachments/assets/5cea679a-9b7f-4ae9-b775-97e81eb8c440" />

Ryan H. <img width="1430" height="890" alt="running-app" src="https://github.com/user-attachments/assets/910dffbe-5050-4286-8c43-962c045fb4c4" />

Andrew B. <img width="2516" height="1348" alt="image" src="https://github.com/user-attachments/assets/5df162ff-b6ae-4b9a-a301-d49a26a24ffa" />

Zachary B. <img width="1439" height="899" alt="Screenshot 2026-10-12 180101" src="https://github.com/user-attachments/assets/1717793c-1171-48bf-a0ae-a032b6098af2" />

Alexander H. <img width="1920" height="1159" alt="Screenshot 2026-10-12 at 6 25 25 PM" src="https://github.com/user-attachments/assets/b02a797e-ceb8-4d95-9247-9fb624a6eda8" />

Kelvin N. G. <img width="1469" height="956" alt="kelvin" src="https://github.com/user-attachments/assets/9bee17af-aecd-4c61-873f-002eb1009d00" />

Cyril A. <img width="1421" height="768" alt="Screenshot 2026-10-19 at 10 29 29 AM" src="https://github.com/user-attachments/assets/d54120ee-4cc7-4e65-9770-4149660458c2" />




# 📝 Notoli

**A personal list application inspired by Notion**

Notoli is my personalized take on a list application, inspired by the
flexibility of Notion databases. It is designed so my wife, Diana, and I can
each use our lists in the way that works best for us, from a simple task
interface to a more structured view.

This JudeVerse app shares its [FullStackTemplate](https://github.com/VanillaIceCube/fullstack-template) foundation with [MacroMapper](https://github.com/VanillaIceCube/macromapper) and [Mera Mera no Mi Chest](https://github.com/VanillaIceCube/mera-mera-no-mi-chest).

## 🎬 Demo

Watch Diana and Andrew plan breakfast tacos for six campers. See both sides of the conversation as they decide who’s packing the tortillas.

https://github.com/user-attachments/assets/53a07d8b-bc2d-47ba-a525-d26ac2fe0f73

[Latest Release](https://github.com/VanillaIceCube/notoli/releases/latest)

## ✨ Features

- Organize tasks into boards and lists, drag them into order, and tap to check them off.
- Share a board and open a notification to jump to the list a collaborator changed.
- Open a task as a note, edit its description, and share its link with another board member.
- Assign work, set a priority and due date, and follow comments and field changes in the activity log.
- Choose which boards and lists you see and when completed tasks disappear.
- Sign up with email or reset a forgotten password by email.
- Connect ChatGPT to find tasks, read or post comments, and update notes with your permission.

## 🔍 Feature Highlights

<details open>
<summary><strong>From Checklist to Conversation</strong></summary>

Turn on **Descriptive Tasks** in **Settings**, then tap “Pack tortillas” to open the note. Leave the setting off for a simple checklist where tapping a title checks it off.

Andrew asks “Corn or flour?” in a comment. Diana’s reply appears while he has the note open.

Open **Details** for the assignee, priority, status, due date and Ticket Record. The activity log opens on All activity. Expand grouped edits for details or filter by Comments or Field changes. Choose your opening view and how edits are grouped in **Settings → Task activity**.

<img src="https://github.com/user-attachments/assets/31378738-a2b9-40b1-943c-ce3e13d54b85" width="240" alt="Andrew asks which tortillas to pack. Diana replies on the note."> <img src="https://github.com/user-attachments/assets/3c8168d8-e538-435f-ad2d-a83c6e74132b" width="240" alt="The Details drawer shows Andrew as the assignee and Breakfast tacos as the list."> <img src="https://github.com/user-attachments/assets/1b30d5ac-af47-4154-b819-3ea2766f286b" width="240" alt="The activity log shows Andrew closing the task after the conversation.">

</details>

<details>
<summary><strong>Follow a Shared Board</strong></summary>

Diana shares Campout with Andrew. When he checks off “Pack tortillas,” she can open the notification to return to their breakfast list.

<img src="https://github.com/user-attachments/assets/2cf7f371-5466-4ca2-ab61-4231f5ef99a0" width="260" alt="Diana owns Campout and shares the board with Andrew."> <img src="https://github.com/user-attachments/assets/3f1b32c8-e2cf-4d29-b589-574af2d17f4b" width="260" alt="Diana receives a notification that Andrew completed Pack tortillas.">

</details>

<details>
<summary><strong>Ask What’s Left to Pack</strong></summary>

Ask ChatGPT for the open tasks on the shared board. The result reflects the same checklist you see on your phone.

<a href="https://github.com/user-attachments/assets/6da4e548-1498-487e-91b9-2a246ba08920"><img src="https://github.com/user-attachments/assets/6da4e548-1498-487e-91b9-2a246ba08920" width="900" alt="The get_tasks response lists Tent stakes and Camp stove. Andrew’s Notoli list shows both items open and Spare headlamp batteries checked off."></a>

</details>

## 🚀 Tech Stack

- **Frontend:** React, Vite, and Material UI.
- **Backend:** Django REST Framework and JWT authentication.
- **Development and Hosting:** Docker, Nginx, and GitHub Actions.

## 📚 Documentation

- **[Architecture](docs/ARCHITECTURE.md):** See how the components fit together.
- **[Agent guide](AGENTS.md):** Follow the working agreements.
- **[Backend](backend/README.md):** Explore the APIs.
- **[MCP](backend/apps/mcp/README.md):** Explore the tools and permissions.
- **[Frontend](frontend/README.md):** Build and test the UI.
- **[Deployment](deploy/README.md):** Run Docker locally and release the app.
- **[Tickets](docs/TICKETS.md):** Write and update tickets.
- **[Setup](docs/SETUP.md):** Configure the repository.
- **[Workflows](docs/WORKFLOWS.md):** Follow the pipelines.
- **[Maintenance](docs/MAINTENANCE.md):** Maintain the automation.
- **[Changelog](CHANGELOG.md):** See what changed.

## ✍️ A Note from the Author

> Okay, so a long time ago, I got really into Notion, then I built an entire dashboard with multiple pages and views, primarily for task tracking, and onboarded Diana and I. And we were happily using it for like 4 months, before Notion told us we ran out of our 'free blocks'. At that point, I had personally sunk in embarrassingly, 10s of hours creating and setting everything up. And Diana liked it for now, so we were like. Well, we can't just chuck it away, we like it, so we both paid for premium, so we could have accounts. Anyways that was like $20 a month :/.
>
> I said, no worries wifey, I recently created and deployed my personal website. I can make us a shared-todo list application no problem! Took maybe like 9 months 😢. And THUS, NOTOLI was born.
>
> The main premise was that I wanted to create a shared todo-list application with multiple views! A more minimalistic view for Diana, and a more detail that I really want view for me!
>
> Anyways, the views didn't happen. What really happened was I got the basics of the todo list happening, with shared workspaces, then battled with deployment, ci/cd, buying my domain, sshing in to find stuff on fire, nuking the database a couple times, learning that I can't run off of the smallest vm digital ocean had to offer, oh, I learned docker, so that was neat. Yeah, basically, my personal site was deployed via app services, which just pointed at a repo. And that would've been $7 per app service. For personal apps, which are meant for really just my wife and I. So that made no sense. I had to learn docker, and then purchase a droplet (a VM), to host all those containers. Much more price efficient, but also made me want to rip my hair out.
>
> Anyways, it's deployed and works! And Diana and I use it today! Check it out!
>
> - [https://notoli.judeandrewalaba.com](https://notoli.judeandrewalaba.com)

## 📜 License

[Modified MIT License (Non-Commercial Use Only)](LICENSE.md).
Commercial use requires separate permission from the copyright holder.

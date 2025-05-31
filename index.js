require("dotenv").config();
const express = require("express");
const cors = require("cors")
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const app = express();
const port = process.env.PORT || 5000;

app.use(
  cors({
    origin: ["http://localhost:5173", "https://grow-go-8c0b2.web.app/"],
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());


var admin = require("firebase-admin");

var serviceAccount = require("./firebase-admin-key.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});



const verifyToken = (req, res, next)=>{
  const token = req.cookies?.token;
  if(!token){
    return res.status(401).send({ message: "unauthorized access" });
  }
  jwt.verify(token, process.env.JWT_ACCESS_SECRET, (err, decoded)=>{
    if (err)
    {
      return res.status(401).send({message: "unauthorized access"})
    }
    req.decoded = decoded
    next();
  })
}


const verifyFirebaseToken = async(req, res, next)=>{
  const authHeader = req.headers?.authorization;
  const token = authHeader.split(" ")[ 1 ];
  if(!token){
    return res.status(401).send({message: 'unauthorized access'})
  }
  const userInfo = await admin.auth().verifyIdToken(token)
  req.tokenEmail = userInfo.email
  next()
}


app.get('/', (req, res)=>{
  res.send("Server running")
})


const uri = `mongodb+srv://${process.env.DB_USER_NAME}:${process.env.DB_PASS}@cluster0.icv8kkq.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    const database = client.db("growGo");
    const plantCollection = database.collection("plant");

    // JWT related api
    app.post("/jwt", (req, res)=>{
      const { email } = req.body;
      const token = jwt.sign({ email }, process.env.JWT_ACCESS_SECRET, { expiresIn: '1d' });
      res.cookie("token", token,{
        httpOnly: true,
        secure: false,
      })
      res.send({success: true})
    })



    // get 6 data for New plant section
    app.get("/new-plant", async (req, res) => {
      const result = await plantCollection.find().limit(6).toArray();
      res.send(result);
    });

    // get all plants
    app.get("/all-plants", async (req, res) => {
      const { sortParams } = req.query;
      let sortField = {};
      if (sortParams !== undefined) {
        sortField = { [sortParams]: 1 };
      }
      const result = await plantCollection.find().sort(sortField).toArray();
      res.send(result);
    });

    // get single plant
    app.get("/plant-detail/:id", async (req, res) => {
      const { id } = req.params;
      const query = { _id: new ObjectId(id) };
      const result = await plantCollection.findOne(query);
      res.send(result);
    });

    //get all plants added by the logged-in user.
    app.get("/my-plants/:email",verifyFirebaseToken, verifyToken, async (req, res) => {
      const { email } = req.params;
      if(email !== req.decoded.email && req.tokenEmail !== email){
        return res.status(403).send({message: "forbidden access"})
      }
      const query = { userEmail: email };
      const result = await plantCollection.find(query).toArray();
      res.send(result);
    });

    app.post("/add-plant", async (req, res) => {
      const data = req.body;
      data.nextWatering = new Date(data.nextWatering);
      data.lastWatered = new Date(data.lastWatered);
      const result = await plantCollection.insertOne(data);
      res.send(result);
    });

    // Update a Plant
    app.put("/update-plant/:id", async(req, res)=>{
      const { id } = req.params;
      const filter = { _id: new ObjectId(id) };
      const data = req.body;
      data.nextWatering = new Date(data.nextWatering);
      data.lastWatered = new Date(data.lastWatered);
      const updatedDoc = {
        $set: {
          ...data
        }
      }
      const result = await plantCollection.updateOne(filter, updatedDoc);
      res.send(result);
    })

    // Delete a plant
    app.delete("/delete-plant/:id", async(req, res)=>{
      const { id } = req.params;
      const query = { _id: new ObjectId(id) };
      const result = await plantCollection.deleteOne(query);
      res.send(result);
    })

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
    app.get('/', (req, res)=>{
      res.send(
        "Pinged your deployment. You successfully connected to MongoDB!"
      );
    })
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.listen(port, ()=>{
  console.log(`Server running at http://localhost:${port}`)
})